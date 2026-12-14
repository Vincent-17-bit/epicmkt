import { describe, it, expect, vi, afterEach } from 'vitest';
import { getCatalogPricing, getLegalDocs, submitApplication } from './mock';
import { categories } from '../../data/categories';
import { legalDocs } from '../../data/legal';
import { setPlanOverride, resetPricing, listApplications } from './mockStore';

const payload = () => ({
  categoryId: 'supermarket-minimart',
  planKey: 'standard',
  owner: { fullName: 'Jane Wanjiku', idType: 'passport', idCountry: 'GB', idNumber: 'A1234567' },
  phone: '0712345678',
  email: 'jane@example.com',
  business: { name: 'Jane Mart', yearEstablished: 2020 },
  location: { country: 'KE', region: 'Kisumu', town: 'Maseno', address: 'Market Road', lat: 0, lng: 34.6 },
  contacts: { businessPhones: ['0712345678'], whatsapp: '0712345678' },
  termsVersion: legalDocs[0].version,
  privacyVersion: legalDocs[1].version,
  agreeTerms: true,
  agreePrivacy: true,
  authorised: true,
});

const slots = ['owner_id_front', 'business_proof'];
const files = (list) => list.map((slot) => ({ slot, file: new File(['x'], 'a.jpg', { type: 'image/jpeg' }) }));

describe('mock adapter', () => {
  it('returns pricing in the live shape for every category', async () => {
    const { categories: cats, globalLimits } = await getCatalogPricing();
    expect(cats).toHaveLength(categories.length);
    cats.forEach((c) => {
      expect(c).toMatchObject({ id: expect.any(String), group: expect.any(String), tier: expect.any(String) });
      expect(Array.isArray(c.template)).toBe(true);
      expect(Array.isArray(c.extraDocs)).toBe(true);
      ['standard', 'premium'].forEach((k) => {
        expect(c.plans[k].price).toEqual(expect.any(Number));
        expect(c.plans[k].limits.items).toBeNull(); // no limit on listed items
        expect(c.plans[k].topBenefits).toHaveLength(3);
      });
    });
    expect(globalLimits.standard.photosPerItem).toBe(7);
  });

  it('returns legal docs keyed like the live adapter', async () => {
    const docs = await getLegalDocs();
    expect(Object.keys(docs)).toEqual(['terms', 'privacy']);
    expect(docs.terms.key_points.length).toBeGreaterThan(0);
  });

  describe('submitApplication', () => {
    const started = () => Date.now() - 60_000;

    it('returns a reference number and reports each file', async () => {
      const status = vi.fn();
      const r = await submitApplication({ payload: payload(), files: files(slots), startedAt: started(), hp: '' }, status);
      expect(r.referenceNo).toMatch(/^EPM-\d{4}-[A-HJ-NP-Z2-9]{6}$/);
      expect(status).toHaveBeenCalledWith('business_proof', 'uploading');
      expect(status).toHaveBeenCalledWith('business_proof', 'done');
    });

    it('rejects too-fast, invalid and incomplete submissions', async () => {
      await expect(submitApplication({ payload: payload(), files: files(slots), startedAt: Date.now() })).rejects.toThrow('too_fast');
      const bad = payload();
      bad.phone = 'x';
      await expect(submitApplication({ payload: bad, files: files(slots), startedAt: started() })).rejects.toMatchObject({ message: 'invalid' });
      await expect(submitApplication({ payload: payload(), files: files(['business_proof']), startedAt: started() })).rejects.toMatchObject({
        message: 'missing_documents',
        details: { slots: ['owner_id_front'] },
      });
    });

    it('accepts an applicant from anywhere in the world with just an ID and one proof of business', async () => {
      const p = payload();
      p.owner = { fullName: 'Ana Souza', idType: 'drivers_licence', idCountry: 'BR', idNumber: '01234567890' };
      p.location = { country: 'BR', region: 'Bahia', town: 'Salvador', address: 'Rua Chile 10', lat: -12.97, lng: -38.5 };
      delete p.business.yearEstablished;
      const r = await submitApplication({ payload: p, files: files(slots), startedAt: started() });
      expect(r.referenceNo).toMatch(/^EPM-/);
      expect(listApplications().at(-1).payload.owner.idType).toBe('drivers_licence');
    });

    it('fakes success for a filled honeypot', async () => {
      const r = await submitApplication({ payload: {}, files: [], startedAt: 0, hp: 'bot' });
      expect(r.referenceNo).toMatch(/^EPM-/);
    });
  });
  describe('pricing and storage', () => {
    afterEach(() => {
      resetPricing();
      localStorage.clear();
    });

    it('reflects a price change on the next fetch with no code change', async () => {
      const price = async () => (await getCatalogPricing()).categories.find((c) => c.id === 'bakery').plans.standard.price;
      const before = await price();
      setPlanOverride('bakery', 'standard', { price: before + 100 });
      expect(await price()).toBe(before + 100);
      resetPricing();
      expect(await price()).toBe(before);
    });

    it('stores the database price even if the client sends another', async () => {
      const p = { ...payload(), price: 1, priceAtSubmission: 1, plan: { price: 1 } };
      const { referenceNo } = await submitApplication({ payload: p, files: files(slots), startedAt: Date.now() - 60_000, hp: '' });
      const saved = listApplications().find((a) => a.referenceNo === referenceNo);
      const listed = (await getCatalogPricing()).categories.find((c) => c.id === 'supermarket-minimart').plans.standard.price;
      expect(saved.priceAtSubmission).toBe(listed);
      expect(saved.status).toBe('submitted');
    });

    it('does not store honeypot submissions', async () => {
      await submitApplication({ payload: {}, files: [], startedAt: 0, hp: 'bot' });
      expect(listApplications()).toHaveLength(0);
    });
  });
});
