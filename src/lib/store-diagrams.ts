/**
 * The measuring drawings of universaldriveshafts.com, rendered by the store's own drawing code and copied here
 * (scripts/export-store-diagrams.php and export-store-sheets.php, run on the store). Generated: do not edit by hand.
 * Part drawings use the same letters as the store's category tables; shaft sheets are the store designer's.
 */
export type StoreLegend = { letter: string; label: string };
export type StorePart = { slug: string; name: string; w: number; h: number; legend: StoreLegend[] };
export type StoreSheet = { id: string; pieces: number; front: string; rear: string; middle: string; w: number; h: number; legend: StoreLegend[] };

export const STORE_PARTS: StorePart[] = [
 {
  "slug": "flange-yokes",
  "name": "Flange Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "C",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "D",
    "label": "Pilot Dia"
   },
   {
    "letter": "E",
    "label": "CJ to Flat"
   },
   {
    "letter": "F",
    "label": "Bolt Holes"
   }
  ]
 },
 {
  "slug": "high-performance-flange-yokes",
  "name": "High Performance Flange Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "C",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "D",
    "label": "Bolt Holes"
   },
   {
    "letter": "E",
    "label": "CJ to Flat"
   },
   {
    "letter": "F",
    "label": "Pilot Dia"
   }
  ]
 },
 {
  "slug": "cv-flange-yokes",
  "name": "CV Flange Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "C",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "D",
    "label": "CL to Face"
   },
   {
    "letter": "E",
    "label": "Pilot Dia"
   },
   {
    "letter": "F",
    "label": "Ball Stud Dia"
   }
  ]
 },
 {
  "slug": "weld-yoke",
  "name": "Weld Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Center U-J to Weld"
   },
   {
    "letter": "C",
    "label": "Tube Dia & Wall"
   },
   {
    "letter": "D",
    "label": "Butt Dia"
   }
  ]
 },
 {
  "slug": "ball-stud-yokes",
  "name": "Ball Stud Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Ball Stud Length & Dia"
   },
   {
    "letter": "C",
    "label": "Butt Dia"
   },
   {
    "letter": "D",
    "label": "Tube Dia & Wall"
   },
   {
    "letter": "E",
    "label": "Center U-J to Weld"
   }
  ]
 },
 {
  "slug": "end-yokes",
  "name": "End Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "CJ to End"
   },
   {
    "letter": "C",
    "label": "Hub Dia"
   },
   {
    "letter": "D",
    "label": "Bore Type"
   },
   {
    "letter": "E",
    "label": "Splines Count"
   },
   {
    "letter": "F",
    "label": "Through Hole"
   },
   {
    "letter": "G",
    "label": "Splines Dia"
   }
  ]
 },
 {
  "slug": "pto-end-yokes",
  "name": "PTO End Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Bore Type"
   },
   {
    "letter": "C",
    "label": "CJ to End"
   },
   {
    "letter": "D",
    "label": "Hub Dia"
   },
   {
    "letter": "E",
    "label": "Through Hole"
   },
   {
    "letter": "F",
    "label": "Bore Dia"
   },
   {
    "letter": "G",
    "label": "Keyway"
   }
  ]
 },
 {
  "slug": "slip-yoke",
  "name": "Slip Yoke",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Center U-Joint to End"
   },
   {
    "letter": "C",
    "label": "Splines Count"
   },
   {
    "letter": "D",
    "label": "Splines Dia"
   }
  ]
 },
 {
  "slug": "transmission-yokes",
  "name": "Transmission Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Hub Dia"
   },
   {
    "letter": "C",
    "label": "Splines Count & Dia"
   },
   {
    "letter": "D",
    "label": "Center U-Joint to End"
   },
   {
    "letter": "E",
    "label": "Counter Bore Dia"
   }
  ]
 },
 {
  "slug": "yoke-shafts",
  "name": "Yoke Shafts",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Splines Count"
   },
   {
    "letter": "C",
    "label": "Splines Dia"
   },
   {
    "letter": "D",
    "label": "CL to End"
   },
   {
    "letter": "E",
    "label": "Splines Length"
   }
  ]
 },
 {
  "slug": "h-yokes",
  "name": "H Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "CJ to CJ"
   },
   {
    "letter": "C",
    "label": "Swing Dia"
   }
  ]
 },
 {
  "slug": "cv-link-yoks",
  "name": "CV Link Yokes",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Ball Stud Dia"
   },
   {
    "letter": "C",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "D",
    "label": "Center U-Joint to End"
   }
  ]
 },
 {
  "slug": "cv-double-joints-heads",
  "name": "CV Double Joint Heads",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Style series"
   },
   {
    "letter": "B",
    "label": "Tube Dia & Wall"
   },
   {
    "letter": "C",
    "label": "Butt Dia"
   },
   {
    "letter": "D",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "E",
    "label": "End to Weld"
   },
   {
    "letter": "F",
    "label": "Bolt Circle Dia"
   }
  ]
 },
 {
  "slug": "tri-quad-prongs",
  "name": "Tri & Quad Prongs",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "B",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "C",
    "label": "Butt Dia"
   },
   {
    "letter": "D",
    "label": "Face to Weld"
   },
   {
    "letter": "E",
    "label": "Nose Bushing Dia"
   },
   {
    "letter": "F",
    "label": "Tube Dia & Wall"
   }
  ]
 },
 {
  "slug": "stub-midship-shaft",
  "name": "Stub & Midship Shaft",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Butt Dia"
   },
   {
    "letter": "B",
    "label": "End to Weld"
   },
   {
    "letter": "C",
    "label": "Splines Count & Dia"
   },
   {
    "letter": "D",
    "label": "Tube Dia"
   },
   {
    "letter": "E",
    "label": "Splines Length"
   },
   {
    "letter": "F",
    "label": "Tube Wall"
   }
  ]
 },
 {
  "slug": "splined-sleeves",
  "name": "Splined Sleeves & Slip Assemblies",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Butt Dia"
   },
   {
    "letter": "C",
    "label": "Splines Count"
   },
   {
    "letter": "D",
    "label": "Splines Dia"
   },
   {
    "letter": "E",
    "label": "Fits to Tube"
   },
   {
    "letter": "F",
    "label": "End to Weld"
   }
  ]
 },
 {
  "slug": "tubing",
  "name": "Driveshaft Tubing",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Tube Length"
   },
   {
    "letter": "B",
    "label": "Tube Wall"
   },
   {
    "letter": "C",
    "label": "Tube Dia"
   }
  ]
 },
 {
  "slug": "premade-driveshafts",
  "name": "Premade Driveshafts",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Tube Diameter"
   }
  ]
 },
 {
  "slug": "certifed-driveshafts",
  "name": "Certified Driveshafts",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "CL to CB"
   }
  ]
 },
 {
  "slug": "short-couple-driveshafts",
  "name": "Short Couple Driveshafts",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "CL to CL"
   },
   {
    "letter": "C",
    "label": "Flange to Flange"
   }
  ]
 },
 {
  "slug": "center-support-bearing",
  "name": "Center Support Bearing",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Bearing ID"
   },
   {
    "letter": "B",
    "label": "Ctr-to-Ctr Mount Holes"
   },
   {
    "letter": "C",
    "label": "Center Bearing to Base"
   }
  ]
 },
 {
  "slug": "u-joints",
  "name": "Universal Joints",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Cap Dia"
   },
   {
    "letter": "C",
    "label": "Lube"
   },
   {
    "letter": "D",
    "label": "Width"
   },
   {
    "letter": "E",
    "label": "Style"
   }
  ]
 },
 {
  "slug": "companion-flanges",
  "name": "Companion Flanges",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "B",
    "label": "Pilot Dia"
   },
   {
    "letter": "C",
    "label": "Through Hole"
   },
   {
    "letter": "D",
    "label": "Hub Dia"
   },
   {
    "letter": "E",
    "label": "Bolt Holes"
   },
   {
    "letter": "F",
    "label": "Splines Count"
   }
  ]
 },
 {
  "slug": "rubber-flex-disc",
  "name": "Rubber Flex Disc",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Bolt Circle Dia"
   },
   {
    "letter": "B",
    "label": "Bolt Hole Count"
   },
   {
    "letter": "C",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "D",
    "label": "Pilot Dia"
   },
   {
    "letter": "E",
    "label": "Disc Width"
   }
  ]
 },
 {
  "slug": "cv-joint-kit",
  "name": "CV Joint Kits",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Splines Count"
   },
   {
    "letter": "B",
    "label": "Outer Dia"
   },
   {
    "letter": "C",
    "label": "Splines Dia"
   },
   {
    "letter": "D",
    "label": "Inner Race Width"
   },
   {
    "letter": "E",
    "label": "Bolt Hole Dia"
   },
   {
    "letter": "F",
    "label": "Outer Race Width"
   }
  ]
 },
 {
  "slug": "increase-bushings",
  "name": "Increase Bushings",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Outer Dia"
   },
   {
    "letter": "B",
    "label": "Inside Dia"
   },
   {
    "letter": "C",
    "label": "From Tube"
   },
   {
    "letter": "D",
    "label": "To Tube"
   },
   {
    "letter": "E",
    "label": "Length"
   }
  ]
 },
 {
  "slug": "nose-bushings",
  "name": "Nose Bushing",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "OD"
   },
   {
    "letter": "B",
    "label": "Inside Dia"
   },
   {
    "letter": "C",
    "label": "Height"
   }
  ]
 },
 {
  "slug": "boot-cans-bearing-retainers",
  "name": "Boot Cans & Bearing Retainers",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Stub Diam"
   },
   {
    "letter": "B",
    "label": "Boot Diam"
   },
   {
    "letter": "C",
    "label": "Height"
   }
  ]
 },
 {
  "slug": "boot-kits",
  "name": "Boot Kits",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Length"
   },
   {
    "letter": "B",
    "label": "Lg Dia Boot"
   },
   {
    "letter": "C",
    "label": "Sm Dia Boot"
   }
  ]
 },
 {
  "slug": "strap-kits",
  "name": "Strap Kits",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Center to Center"
   },
   {
    "letter": "C",
    "label": "Thread Dia"
   },
   {
    "letter": "D",
    "label": "Fits Cap Dia"
   },
   {
    "letter": "E",
    "label": "Bolt Length"
   }
  ]
 },
 {
  "slug": "u-bolt-kits",
  "name": "U Bolt Kits",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Thread Dia"
   }
  ]
 },
 {
  "slug": "hardware",
  "name": "Hardware",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Thread Size"
   },
   {
    "letter": "B",
    "label": "Length under head"
   },
   {
    "letter": "C",
    "label": "Grade"
   },
   {
    "letter": "D",
    "label": "Hex Size"
   }
  ]
 },
 {
  "slug": "nuts",
  "name": "Nuts",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Self locking"
   },
   {
    "letter": "B",
    "label": "Thickness"
   },
   {
    "letter": "C",
    "label": "Thread Size"
   },
   {
    "letter": "D",
    "label": "Hex"
   }
  ]
 },
 {
  "slug": "lube-zerk-fittings",
  "name": "Lube Zerk Fittings",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Hex"
   },
   {
    "letter": "B",
    "label": "Overall Length"
   },
   {
    "letter": "C",
    "label": "Thread Size"
   }
  ]
 },
 {
  "slug": "snap-rings",
  "name": "Snap Rings",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Thickness"
   },
   {
    "letter": "B",
    "label": "Fits Brg Dia"
   },
   {
    "letter": "C",
    "label": "Style"
   }
  ]
 },
 {
  "slug": "washers-snap-rings",
  "name": "Washers & Snap Rings",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Thickness"
   },
   {
    "letter": "B",
    "label": "Inside Dia"
   },
   {
    "letter": "C",
    "label": "Outside Dia"
   }
  ]
 },
 {
  "slug": "dust-cap-press-on-and-threaded",
  "name": "Dust cap Press On & Threaded",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Inside Dia"
   },
   {
    "letter": "C",
    "label": "Seal Od Id"
   },
   {
    "letter": "D",
    "label": "Seal Type"
   },
   {
    "letter": "E",
    "label": "Washer Od Id"
   },
   {
    "letter": "F",
    "label": "Diameter"
   }
  ]
 },
 {
  "slug": "boot-clamps",
  "name": "Boot Clamps",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Diameter"
   },
   {
    "letter": "B",
    "label": "Type"
   }
  ]
 },
 {
  "slug": "u-joint-seal-protectors",
  "name": "U-Joint Seal Protectors",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Brg Dia"
   },
   {
    "letter": "B",
    "label": "Ujoint Number"
   }
  ]
 },
 {
  "slug": "cv-ball-kit",
  "name": "CV Ball Kits",
  "w": 480,
  "h": 270,
  "legend": [
   {
    "letter": "A",
    "label": "Series"
   },
   {
    "letter": "B",
    "label": "Ball Dia"
   },
   {
    "letter": "C",
    "label": "Seal Height"
   },
   {
    "letter": "D",
    "label": "Seal OD"
   },
   {
    "letter": "E",
    "label": "Stud bore dia"
   }
  ]
 }
];

export const STORE_SHEETS: StoreSheet[] = [
 {
  "id": "1-slip-caps",
  "pieces": 1,
  "front": "Slip yoke",
  "rear": "U-joint, bearing caps",
  "middle": "",
  "w": 1260,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-slip-flange",
  "pieces": 1,
  "front": "Slip yoke",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1258,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to flange face"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-slip-dc",
  "pieces": 1,
  "front": "Slip yoke",
  "rear": "Double cardan, flange",
  "middle": "",
  "w": 1340,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to flange face"
   },
   {
    "letter": "B",
    "label": "U-joint center to inner U-joint center (next to the tube)"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-slip-cv",
  "pieces": 1,
  "front": "Slip yoke",
  "rear": "CV joint, bolt-on",
  "middle": "",
  "w": 1220,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to CV joint mounting face"
   },
   {
    "letter": "B",
    "label": "U-joint center to CV joint mounting face"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-flange-flange",
  "pieces": 1,
  "front": "Flange yoke",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1130,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-flange-caps",
  "pieces": 1,
  "front": "Flange yoke",
  "rear": "U-joint, bearing caps",
  "middle": "",
  "w": 1132,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-caps-caps",
  "pieces": 1,
  "front": "U-joint, bearing caps",
  "rear": "U-joint, bearing caps",
  "middle": "",
  "w": 1134,
  "h": 298,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: U-joint center to U-joint center"
   },
   {
    "letter": "B",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "C",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-caps-flange",
  "pieces": 1,
  "front": "U-joint, bearing caps",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1132,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: U-joint center to flange face"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-dc-caps",
  "pieces": 1,
  "front": "Double cardan, flange",
  "rear": "U-joint, bearing caps",
  "middle": "",
  "w": 1214,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to U-joint center"
   },
   {
    "letter": "B",
    "label": "Inner U-joint center (next to the tube) to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-dc-flange",
  "pieces": 1,
  "front": "Double cardan, flange",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1212,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "Inner U-joint center (next to the tube) to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-cv-cv",
  "pieces": 1,
  "front": "CV joint, bolt-on",
  "rear": "CV joint, bolt-on",
  "middle": "",
  "w": 1054,
  "h": 298,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: CV joint mounting face to CV joint mounting face"
   },
   {
    "letter": "B",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "C",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-cv-flange",
  "pieces": 1,
  "front": "CV joint, bolt-on",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1092,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: CV joint mounting face to flange face"
   },
   {
    "letter": "B",
    "label": "CV joint mounting face to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-yokeshaft-caps",
  "pieces": 1,
  "front": "Yoke with splined shaft",
  "rear": "U-joint, bearing caps",
  "middle": "",
  "w": 1234,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the splined shaft to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-yokeshaft-flange",
  "pieces": 1,
  "front": "Yoke with splined shaft",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1232,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the splined shaft to flange face"
   },
   {
    "letter": "B",
    "label": "U-joint center to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-companion-companion",
  "pieces": 1,
  "front": "Companion flange, no U-joint",
  "rear": "Companion flange, no U-joint",
  "middle": "",
  "w": 1020,
  "h": 298,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "C",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "1-flex-flange",
  "pieces": 1,
  "front": "Flex disc",
  "rear": "Flange yoke",
  "middle": "",
  "w": 1124,
  "h": 350,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flex disc mounting face to flange face"
   },
   {
    "letter": "B",
    "label": "Flex disc mounting face to U-joint center"
   },
   {
    "letter": "C",
    "label": "Tube length, weld to weld"
   },
   {
    "letter": "D",
    "label": "Tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-caps-ujoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "U-joint, bearing caps",
  "middle": "U-joint coupling",
  "w": 1260,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to U-joint center"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-caps-slipjoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "U-joint, bearing caps",
  "middle": "Slip yoke coupling",
  "w": 1260,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to U-joint center"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-caps-flangejoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "U-joint, bearing caps",
  "middle": "Flange coupling",
  "w": 1260,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to U-joint center"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to coupling flange face"
   },
   {
    "letter": "E",
    "label": "Coupling flange face to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-flange-ujoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "Flange yoke",
  "middle": "U-joint coupling",
  "w": 1258,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to flange face"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-flange-slipjoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "Flange yoke",
  "middle": "Slip yoke coupling",
  "w": 1258,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to flange face"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-slip-flange-flangejoint",
  "pieces": 2,
  "front": "Slip yoke",
  "rear": "Flange yoke",
  "middle": "Flange coupling",
  "w": 1258,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: End of the slip yoke to flange face"
   },
   {
    "letter": "B",
    "label": "End of the slip yoke to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to coupling flange face"
   },
   {
    "letter": "E",
    "label": "Coupling flange face to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-flange-ujoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "Flange yoke",
  "middle": "U-joint coupling",
  "w": 1130,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-flange-slipjoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "Flange yoke",
  "middle": "Slip yoke coupling",
  "w": 1130,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-flange-flangejoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "Flange yoke",
  "middle": "Flange coupling",
  "w": 1130,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to flange face"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to flange face"
   },
   {
    "letter": "D",
    "label": "U-joint center to coupling flange face"
   },
   {
    "letter": "E",
    "label": "Coupling flange face to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-caps-ujoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "U-joint, bearing caps",
  "middle": "U-joint coupling",
  "w": 1132,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to U-joint center"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-caps-slipjoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "U-joint, bearing caps",
  "middle": "Slip yoke coupling",
  "w": 1132,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to U-joint center"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-flange-caps-flangejoint",
  "pieces": 2,
  "front": "Flange yoke",
  "rear": "U-joint, bearing caps",
  "middle": "Flange coupling",
  "w": 1132,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: Flange face to U-joint center"
   },
   {
    "letter": "B",
    "label": "Flange face to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to coupling flange face"
   },
   {
    "letter": "E",
    "label": "Coupling flange face to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-caps-caps-ujoint",
  "pieces": 2,
  "front": "U-joint, bearing caps",
  "rear": "U-joint, bearing caps",
  "middle": "U-joint coupling",
  "w": 1134,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: U-joint center to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-caps-caps-slipjoint",
  "pieces": 2,
  "front": "U-joint, bearing caps",
  "rear": "U-joint, bearing caps",
  "middle": "Slip yoke coupling",
  "w": 1134,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: U-joint center to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to center of the middle U-joint"
   },
   {
    "letter": "E",
    "label": "Center of the middle U-joint to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 },
 {
  "id": "2-caps-caps-flangejoint",
  "pieces": 2,
  "front": "U-joint, bearing caps",
  "rear": "U-joint, bearing caps",
  "middle": "Flange coupling",
  "w": 1134,
  "h": 402,
  "legend": [
   {
    "letter": "A",
    "label": "Overall length: U-joint center to U-joint center"
   },
   {
    "letter": "B",
    "label": "U-joint center to the center of the support bearing"
   },
   {
    "letter": "C",
    "label": "Center of the support bearing to U-joint center"
   },
   {
    "letter": "D",
    "label": "U-joint center to coupling flange face"
   },
   {
    "letter": "E",
    "label": "Coupling flange face to U-joint center"
   },
   {
    "letter": "F",
    "label": "Front tube length, weld to weld"
   },
   {
    "letter": "G",
    "label": "Rear tube length, weld to weld"
   },
   {
    "letter": "H",
    "label": "Front tube outside diameter"
   },
   {
    "letter": "I",
    "label": "Rear tube outside diameter"
   }
  ]
 }
];

export type StoreDrawing = { src: string; title: string; w: number; h: number; legend: StoreLegend[] };

/** "part:<slug>" or "shaft:<id>" to the drawing and its legend. */
export function storeDrawing(id: string): StoreDrawing | null {
  if (id.startsWith("part:")) {
    const p = STORE_PARTS.find((x) => x.slug === id.slice(5));
    return p ? { src: `/store-diagrams/part/${p.slug}.svg`, title: `How to measure: ${p.name}`, w: p.w, h: p.h, legend: p.legend } : null;
  }
  if (id.startsWith("shaft:")) {
    const s = STORE_SHEETS.find((x) => x.id === id.slice(6));
    if (!s) return null;
    const ends = `${s.front} at the front, ${s.rear.toLowerCase()} at the rear`;
    return {
      src: `/store-diagrams/shaft/${s.id}.svg`,
      title: s.pieces === 2 ? `Two-piece driveshaft: ${ends}, ${s.middle.toLowerCase()}` : `One-piece driveshaft: ${ends}`,
      w: s.w,
      h: s.h,
      legend: s.legend,
    };
  }
  return null;
}
