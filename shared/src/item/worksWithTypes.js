const SMART = ["Alexa device", "Google Home", "Apple HomeKit", "Smart hub", "Wi-Fi router"];
const VEHICLE = ["Car make and model", "Motorbike model", "Truck or lorry"];
const PHONES = ["iPhone", "Samsung Galaxy", "Tecno", "Infinix", "Xiaomi", "Oppo"];
const PRINTERS = ["HP printer", "Epson printer", "Canon printer", "Brother printer"];

export const WORKS_WITH_TYPES = Object.freeze({
  "led-bulb": [...SMART, "Dimmer switch"],
  "led-strip": [...SMART, "Remote controller", "12V power adapter"],
  "light-fitting": ["Dimmer switch", "Smart bulb", "Remote controller"],
  "socket-switch": ["Smart hub", "Alexa device", "Dimmer"],
  "speaker-soundbar": ["Alexa device", "Google Home", "Bluetooth phone", "TV with HDMI ARC"],
  tv: ["Streaming stick", "Soundbar", "Decoder", "Wall bracket"],
  "earphones-headphones": ["iPhone", "Android phone", "Laptop", "TV"],
  "cctv-camera-kit": ["Wi-Fi router", "Mobile app", "Memory card", "DVR or NVR"],
  "alarm-electric-fence": ["Energizer", "12V battery", "Siren", "Remote control"],
  "router-extender": ["Wi-Fi router", "Fibre ONT", "Mesh system"],
  "extension-multi-plug": ["Surge protector", "Wall socket"],
  phone: ["SIM card", "Charger", "Memory card"],
  "phone-case": PHONES,
  "screen-protector": PHONES,
  "phone-charger": ["USB-C phone", "iPhone (Lightning)", "Fast-charge cable"],
  "power-bank": ["USB-C phone", "iPhone", "Tablet", "Earbuds"],
  cable: ["USB-C device", "Lightning device", "Micro-USB device", "HDMI TV"],
  laptop: ["Docking station", "External monitor", "Wireless mouse"],
  tablet: ["Keyboard case", "Stylus", "SIM card"],
  "laptop-charger": ["Dell laptop", "HP laptop", "Lenovo laptop", "MacBook"],
  "mouse-keyboard": ["Windows laptop", "MacBook", "Android tablet", "Smart TV"],
  "memory-card": ["Phone", "Camera", "Dash cam", "Laptop"],
  "adapter-converter": ["HDMI", "USB-C", "VGA", "Ethernet"],
  "power-adapter": ["Laptop", "Router", "CCTV camera", "LED strip"],
  "travel-adapter": ["UK plug", "US plug", "EU plug"],
  printer: ["Ink cartridge", "Toner", "Wi-Fi network", "Phone app"],
  "ink-toner": PRINTERS,
  "car-battery": VEHICLE,
  "spare-part": VEHICLE,
  "used-spare-part": VEHICLE,
  tyre: VEHICLE,
  "wiper-blade": VEHICLE,
  "car-accessories-care": VEHICLE,
  "engine-oil": VEHICLE,
  "motorbike-parts-gear": ["Motorbike model"],
  "large-battery": ["Inverter", "Solar panel", "Car", "UPS"],
  "small-battery": ["Remote control", "Torch", "Clock", "Toy"],
  "solar-battery-inverter": ["Solar panel", "Battery bank", "Charge controller", "Grid power"],
  "solar-panel": ["Inverter", "Battery", "Charge controller", "Mounting rails"],
  "circuit-breaker": ["Distribution board", "Consumer unit"],
  "water-dispenser-filter": ["Water dispenser", "Tap", "Water tank"],
  "lpg-accessories": ["6 kg cylinder", "13 kg cylinder", "Gas cooker"],
  "hand-power-tools": ["Battery pack", "Charger", "Drill bits", "Saw blades"],
  appliance: ["Washing machine", "Fridge", "Cooker", "Water dispenser"],
  watch: ["Watch strap", "Phone app", "Charger"]
});

export const worksWithPartners = (typeId) => WORKS_WITH_TYPES[typeId] ?? null;
