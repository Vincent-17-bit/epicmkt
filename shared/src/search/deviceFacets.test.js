import test from "node:test";
import assert from "node:assert/strict";
import { describe } from "./search.js";

const phone = {
  id: "p1",
  kind: "product",
  name: 'Samsung Galaxy A17 4G AI Smartphone 6.7" Super AMOLED Helio G99 50MP 5000mAh 25W',
  brand: "Samsung",
  business: { categoryId: "phones-accessories" },
  specs: [
    { label: "Back Camera", value: "50.0MP" },
    { label: "Front Camera", value: "5MP" },
    { label: "RAM", value: "4GB" },
    { label: "Battery Capacity", value: "5000mAh" },
    { label: "NFC/NFC Models", value: "Not Support" },
    { label: "Screen Refresh Rate", value: "120Hz" },
    { label: "Fingerprint", value: "Yes" }
  ]
};

test("a phone is read for camera, battery, display, chipset and features", () => {
  const d = describe(phone);
  assert.equal(d.kind.id, "phones");
  assert.deepEqual([...d.facetValues.phoneCamera], ["33-63"]);
  assert.deepEqual([...d.facetValues.phoneBattery], ["5000-5999"]);
  assert.deepEqual([...d.facetValues.displayType], ["amoled"]);
  assert.deepEqual([...d.facetValues.chipset], ["mediatek"]);
  assert.deepEqual([...d.facetValues.refreshRate], ["76-144"]);
  const features = [...d.facetValues.phoneFeatures];
  assert.ok(features.includes("fingerprint") && features.includes("fast"));
  assert.ok(!features.includes("nfc"));
});

test("a laptop is read for type, graphics, resolution and features", () => {
  const d = describe({
    id: "l1",
    kind: "product",
    name: "Lenovo Legion 5 Gaming Laptop Core i7 16GB RAM 512GB SSD RTX 4060 15.6 inch FHD 144Hz",
    business: { categoryId: "electronics-computers" },
    specs: [{ label: "Keyboard", value: "Backlit, with numeric keypad" }]
  });
  assert.equal(d.kind.id, "laptops");
  assert.ok(d.facetValues.laptopType.has("gaming"));
  assert.ok(d.facetValues.gpu.has("nvidia"));
  assert.ok(d.facetValues.resolution.has("fhd"));
  assert.ok(d.facetValues.laptopFeatures.has("backlit"));
});

test("a TV is read for technology, tuner and HDR", () => {
  const d = describe({
    id: "t1",
    kind: "product",
    name: "Hisense 55 inch 4K UHD QLED Smart TV VIDAA built-in DVB-T2 HDR10 Dolby Vision 120Hz",
    business: { categoryId: "electronics-appliances" },
    specs: []
  });
  assert.equal(d.kind.id, "tvs");
  assert.ok(d.facetValues.tvTech.has("qled"));
  assert.ok(d.facetValues.tvFeatures.has("dvb"));
  assert.ok(d.facetValues.hdr.has("hdr10") && d.facetValues.hdr.has("dolby"));
});
