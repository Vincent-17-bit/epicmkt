export function cardItemOf(svc, business = {}) {
  const priced = Number.isFinite(svc.priceKes);
  const range = svc.priceRange;
  return {
    ...svc,
    pricing: priced ? { regularPrice: svc.priceKes, salePrice: svc.priceKes, savings: 0, discountPercent: 0, ...(range ? { hasRange: true, priceMin: range.min, priceMax: range.max } : {}) } : null,
    flash: null,
    businessId: business.id,
    businessSlug: business.slug,
    business: business.id ? { id: business.id, slug: business.slug, name: business.name, categoryId: business.categoryId, official: business.official === true } : undefined
  };
}
