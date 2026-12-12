import { describe, it, expect } from 'vitest';
import { categories } from '../data/categories';
import { applicationSchema, normalizePhone, requiredSlots, allowedSlots, clean } from './validators';

const base = () => ({
  categoryId: 'bakery',
  planKey: 'standard',
  owner: { fullName: 'Jane Wanjiku', idType: 'national_id', idCountry: 'KE', idNumber: '12345678' },
  phone: '0712 345 678',
  altPhone: '',
  email: ' Jane@Example.com ',
  business: {
    name: 'Jane Bakes', yearEstablished: 2020, shortDescription: 'Fresh bread daily',
  },
  location: { country: 'KE', region: 'Kisumu', town: 'Maseno', address: 'Market Road', lat: -0.0, lng: 34.6 },
  contacts: { businessPhones: ['0712345678'], whatsapp: '+254712345678', website: '', socials: {} },
  templateValues: {},
  conditionalDocs: {},
  termsVersion: 'v1',
  privacyVersion: 'v1',
  agreeTerms: true,
  agreePrivacy: true,
  authorised: true,
});

const paths = (r) => r.error.issues.map((i) => i.path.join('.'));

describe('normalizePhone', () => {
  it('accepts Kenyan and international formats and rejects the rest', () => {
    expect(normalizePhone('0712345678')).toBe('+254712345678');
    expect(normalizePhone('0112 345 678')).toBe('+254112345678');
    expect(normalizePhone('+254 712-345-678')).toBe('+254712345678');
    expect(normalizePhone('254712345678')).toBe('+254712345678');
    expect(normalizePhone('0202345678')).toBe('+254202345678');
    expect(normalizePhone('+44 7911 123456')).toBe('+447911123456');
    expect(normalizePhone('0044 7911 123456')).toBe('+447911123456');
    expect(normalizePhone('+1 (415) 555-2671')).toBe('+14155552671');
    expect(normalizePhone('12345')).toBeNull();
  });
});

describe('applicationSchema', () => {
  it('accepts a valid unregistered application and normalises it', () => {
    const r = applicationSchema.safeParse(base());
    expect(r.success).toBe(true);
    expect(r.data.phone).toBe('+254712345678');
    expect(r.data.email).toBe('jane@example.com');
    expect(r.data.altPhone).toBeUndefined();
    expect(r.data.contacts.website).toBeUndefined();
  });

  it('accepts an ID from any country and any of the four document kinds', () => {
    const cases = [
      ['passport', 'GB', '123456789'],
      ['national_id', 'DE', 'T22000129'],
      ['drivers_licence', 'US', 'D123-4567-8901'],
      ['residence_permit', 'AE', '784-1990-1234567-1'],
      ['passport', 'IN', 'ab 123456'],
    ];
    for (const [idType, idCountry, idNumber] of cases) {
      const a = base();
      a.owner = { fullName: 'Jane Wanjiku', idType, idCountry, idNumber };
      expect(applicationSchema.safeParse(a).success, `${idType} ${idNumber}`).toBe(true);
    }
  });

  it('accepts applicants from every region: any script in names, ID numbers with dots or slashes, local phone formats', () => {
    const cases = [
      ['BR', 'João da Silva', 'national_id', '123.456.789-09', '+5511987654321'],
      ['JP', '山田 太郎', 'residence_permit', 'AB12345678CD', '+819012345678'],
      ['CN', '王小明', 'national_id', '11010519491231002X', '+8613812345678'],
      ['SA', 'محمد العتيبي', 'national_id', '1234567890', '+966512345678'],
      ['EG', 'أحمد حسن', 'national_id', '٢٩٠٠١٠١١٢٣٤٥٦٧', '+201001234567'],
      ['IN', 'अनिल कुमार', 'national_id', '2345 6789 0123', '+919876543210'],
      ['RU', 'Иван Петров', 'passport', '1234 567890', '+79123456789'],
      ['PK', 'محمد علی', 'national_id', '35202-1234567-1', '+923001234567'],
      ['MX', 'José Hernández', 'national_id', 'HEGJ800101HDFRRN09', '+525512345678'],
      ['US', 'Maria Garcia', 'drivers_licence', 'D123-4567-8901', '+14155552671'],
      ['ZA', 'Thabo Mokoena', 'national_id', '8001015009087', '+27821234567'],
      ['NG', 'Chinedu Okafor', 'national_id', '12345678901', '+2348012345678'],
      ['NZ', 'Aroha Ngata', 'drivers_licence', 'AB123456', '+64211234567'],
      ['ET', 'አበበ በቀለ', 'national_id', '1234567890123456', '+251911234567'],
    ];
    for (const [c, fullName, idType, idNumber, ph] of cases) {
      const a = base();
      a.owner = { fullName, idType, idCountry: c, idNumber };
      a.location = { country: c, town: 'Town', address: '1 Main Street', lat: -33.9, lng: 151.2 };
      a.phone = ph; a.contacts = { businessPhones: [ph], whatsapp: ph, socials: {} };
      const r = applicationSchema.safeParse(a);
      expect(r.success, `${c} ${JSON.stringify(r.error?.issues)}`).toBe(true);
    }
  });

  it('takes the shop time zone from the device, and rejects an unknown one', () => {
    const a = base();
    a.timezone = 'Asia/Tokyo';
    expect(applicationSchema.safeParse(a).success).toBe(true);
    a.timezone = 'Mars/Olympus';
    expect(paths(applicationSchema.safeParse(a))).toContain('timezone');
    delete a.timezone;
    expect(applicationSchema.safeParse(a).success).toBe(true);
  });

  it('still reads a Maisha Card from an older application', () => {
    const a = base();
    a.owner.idType = 'maisha_card';
    expect(applicationSchema.safeParse(a).success).toBe(true);
  });

  it('rejects an implausible ID number, an unknown kind and a missing country', () => {
    const a = base();
    a.owner.idNumber = 'A1';
    expect(paths(applicationSchema.safeParse(a))).toContain('owner.idNumber');
    const b = base();
    b.owner.idType = 'library_card';
    expect(paths(applicationSchema.safeParse(b))).toContain('owner.idType');
    const c = base();
    delete c.owner.idCountry;
    delete c.location.country;
    expect(paths(applicationSchema.safeParse(c))).toEqual(expect.arrayContaining(['owner.idCountry', 'location.country']));
  });

  it('needs no permit, tax PIN or registration, and takes them as plain optional text', () => {
    const a = base();
    expect(applicationSchema.safeParse(a).success).toBe(true);
    a.business.regNumber = 'HRB 12345';
    a.business.taxId = 'GB123456789';
    expect(applicationSchema.safeParse(a).success).toBe(true);
  });

  it('blocks links and emoji in names and strips tags', () => {
    const a = base();
    a.business.name = 'Visit www.spam.com';
    a.owner.fullName = 'Jane 😀 Doe';
    expect(paths(applicationSchema.safeParse(a))).toEqual(expect.arrayContaining(['business.name', 'owner.fullName']));
    expect(clean(' <b>Hi</b>   there ')).toBe('Hi there');
  });

  it('accepts a pin anywhere on Earth, rejects one off the map, and requires consent', () => {
    const far = base();
    far.location = { country: 'NZ', town: 'Auckland', address: '1 Queen Street', lat: -36.85, lng: 174.76 };
    expect(applicationSchema.safeParse(far).success).toBe(true);
    const a = base();
    a.location.lat = 95;
    a.agreeTerms = false;
    expect(paths(applicationSchema.safeParse(a))).toEqual(expect.arrayContaining(['location.lat', 'agreeTerms']));
  });

  it('rejects bad phones, urls and too many business phones', () => {
    const a = base();
    a.contacts.businessPhones = ['0712345678', '0712345679', '0712345680', '0712345681'];
    a.contacts.website = 'ftp://x.com';
    expect(paths(applicationSchema.safeParse(a))).toEqual(expect.arrayContaining(['contacts.businessPhones', 'contacts.website']));
  });
});

describe('document slots', () => {
  const cat = {
    extraDocs: [
      { key: 'a', rule: 'required' },
      { key: 'b', rule: 'conditional' },
      { key: 'c', rule: 'optional' },
    ],
  };

  it('asks for a photo ID and one proof of the business, whatever the ID or registration', () => {
    expect(requiredSlots(cat, {})).toEqual(['owner_id_front', 'business_proof', 'cat_a']);
    expect(requiredSlots(cat, { conditionalDocs: { b: true } })).toEqual(['owner_id_front', 'business_proof', 'cat_a', 'cat_b']);
  });

  it('computes allowed slots including optional documents', () => {
    expect(allowedSlots(cat)).toEqual(expect.arrayContaining(['cat_a', 'cat_b', 'cat_c', 'owner_id_back', 'business_proof', 'workplace_photo', 'br_cert']));
  });

  it('also reads the database field name extra_docs', () => {
    expect(allowedSlots({ extra_docs: [{ key: 'z', rule: 'optional' }] })).toContain('cat_z');
  });
});

describe('required slots for real categories', () => {
  const cat = (id) => categories.find((c) => c.id === id);
  const base = { conditionalDocs: {} };

  it('asks every shop for the same two documents', () => {
    expect(requiredSlots(cat('supermarket-minimart'), base)).toEqual(['owner_id_front', 'business_proof']);
  });

  it('adds category documents', () => {
    expect(requiredSlots(cat('chemist'), base)).toEqual(expect.arrayContaining(['cat_ppb_premises_licence', 'cat_pharmacist_registration']));
    const agro = (d) => requiredSlots(cat('agrovet'), { ...base, conditionalDocs: d });
    expect(agro({})).not.toContain('cat_pcpb_licence');
    expect(agro({ pcpb_licence: true })).toContain('cat_pcpb_licence');
    expect(agro({ pcpb_licence: true })).not.toContain('cat_kvb_registration');
    expect(agro({ pcpb_licence: true, kvb_registration: true })).toEqual(expect.arrayContaining(['cat_pcpb_licence', 'cat_kvb_registration']));
  });

  it('asks for the KEBS mark only when the seller says so', () => {
    const water = (d) => requiredSlots(cat('water-refill'), { ...base, conditionalDocs: d });
    expect(water({})).toContain('cat_public_health_cert');
    expect(water({})).not.toContain('cat_kebs_mark');
    expect(water({ kebs_mark: true })).toContain('cat_kebs_mark');
  });
});

describe('optional year', () => {
  it('does not require the year established', () => {
    const a = base();
    delete a.business.yearEstablished;
    expect(applicationSchema.safeParse(a).success).toBe(true);
    a.business.yearEstablished = 1850;
    expect(paths(applicationSchema.safeParse(a))).toContain('business.yearEstablished');
  });
});
