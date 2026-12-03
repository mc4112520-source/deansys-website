-- ============================================================
-- DEANSYS Phase 3: Dynamic Products & Services Management
-- ============================================================
-- Run this migration in Supabase SQL Editor AFTER Phase 2.
-- Safe & idempotent:
-- - Does NOT drop or modify quotation_enquiries or quotation-attachments.
-- - Seeds existing 6 products & 6 services with ON CONFLICT DO NOTHING.
-- - Public visitors can ONLY read active catalog items and catalog images.
-- - Only authorized active DEANSYS admins (is_deansys_admin()) can
--   create, edit, or delete products, services, and catalog images.
-- ============================================================

-- 1. Products Table
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Industrial Components',
  short_description TEXT NOT NULL,
  full_description TEXT NOT NULL,
  image TEXT NOT NULL,
  gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
  applications JSONB NOT NULL DEFAULT '[]'::jsonb,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  cad_formats_available JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_placeholder BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_sort_created ON public.products (sort_order ASC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_active ON public.products (is_active);

-- 2. Services Table
CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  short_description TEXT NOT NULL,
  full_description TEXT NOT NULL,
  icon_name TEXT NOT NULL DEFAULT 'Box',
  image TEXT NOT NULL,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  tools_used JSONB NOT NULL DEFAULT '[]'::jsonb,
  turnaround_estimate TEXT NOT NULL DEFAULT '3-5 Business Days',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_sort_created ON public.services (sort_order ASC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_services_active ON public.services (is_active);

-- 3. Sync updated_at triggers (reusing Phase 2 handle_updated_at)
DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Table Privileges & Row Level Security (public.products)
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.products FROM PUBLIC;
REVOKE ALL ON TABLE public.products FROM anon;
REVOKE ALL ON TABLE public.products FROM authenticated;

GRANT SELECT ON TABLE public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated;

DROP POLICY IF EXISTS "Public read active products" ON public.products;
DROP POLICY IF EXISTS "Authenticated read active or admin products" ON public.products;
DROP POLICY IF EXISTS "Admin insert products" ON public.products;
DROP POLICY IF EXISTS "Admin update products" ON public.products;
DROP POLICY IF EXISTS "Admin delete products" ON public.products;

CREATE POLICY "Public read active products"
  ON public.products
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated read active or admin products"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_deansys_admin());

CREATE POLICY "Admin insert products"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_deansys_admin());

CREATE POLICY "Admin update products"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (public.is_deansys_admin())
  WITH CHECK (public.is_deansys_admin());

CREATE POLICY "Admin delete products"
  ON public.products
  FOR DELETE
  TO authenticated
  USING (public.is_deansys_admin());

-- 5. Table Privileges & Row Level Security (public.services)
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.services FROM PUBLIC;
REVOKE ALL ON TABLE public.services FROM anon;
REVOKE ALL ON TABLE public.services FROM authenticated;

GRANT SELECT ON TABLE public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.services TO authenticated;

DROP POLICY IF EXISTS "Public read active services" ON public.services;
DROP POLICY IF EXISTS "Authenticated read active or admin services" ON public.services;
DROP POLICY IF EXISTS "Admin insert services" ON public.services;
DROP POLICY IF EXISTS "Admin update services" ON public.services;
DROP POLICY IF EXISTS "Admin delete services" ON public.services;

CREATE POLICY "Public read active services"
  ON public.services
  FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY "Authenticated read active or admin services"
  ON public.services
  FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_deansys_admin());

CREATE POLICY "Admin insert services"
  ON public.services
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_deansys_admin());

CREATE POLICY "Admin update services"
  ON public.services
  FOR UPDATE
  TO authenticated
  USING (public.is_deansys_admin())
  WITH CHECK (public.is_deansys_admin());

CREATE POLICY "Admin delete services"
  ON public.services
  FOR DELETE
  TO authenticated
  USING (public.is_deansys_admin());

-- 6. Catalog Images Storage Bucket (Admin-Managed, Public Read-Only)
-- Limit: 10 MB (10,485,760 bytes)
-- Allowed MIME types: PNG, JPEG, WebP only
-- Note: quotation-attachments bucket remains strictly private and untouched.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-images',
  'catalog-images',
  true,
  10485760,
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp'
  ];

DROP POLICY IF EXISTS "Public read catalog images" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload catalog images" ON storage.objects;
DROP POLICY IF EXISTS "Admin update catalog images" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete catalog images" ON storage.objects;

CREATE POLICY "Public read catalog images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'catalog-images');

CREATE POLICY "Admin upload catalog images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'catalog-images'
    AND public.is_deansys_admin()
  );

CREATE POLICY "Admin update catalog images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'catalog-images'
    AND public.is_deansys_admin()
  )
  WITH CHECK (
    bucket_id = 'catalog-images'
    AND public.is_deansys_admin()
  );

CREATE POLICY "Admin delete catalog images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'catalog-images'
    AND public.is_deansys_admin()
  );

-- 7. Initial Catalog Seed (Preserves existing website products & services)
INSERT INTO public.products (
  id, name, category, short_description, full_description, image, gallery,
  specifications, applications, features, cad_formats_available, is_placeholder, sort_order
)
VALUES
(
  'vt-hc-250t',
  'Heavy-Duty Industrial Hydraulic Cylinder',
  'Hydraulic Systems',
  'Precision-honed double-acting hydraulic cylinder engineered for high-pressure stamping, pressing, and heavy industrial actuation.',
  'The VT-HC series hydraulic cylinders are engineered for demanding continuous-duty applications where thermal surge pressures and shock loads occur. Constructed from high-tensile cold-drawn ST52 steel tubing with internal micro-honing down to Ra 0.2 µm, each unit features an induction-hardened, hard-chrome-plated piston rod and multi-lip polyurethane step-seal packaging.',
  'https://images.unsplash.com/photo-1581092162384-8987c1d64718?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1581092162384-8987c1d64718?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Bore Diameters","value":"Ø 50 mm to Ø 320 mm"},{"label":"Stroke Length","value":"Up to 3,500 mm"},{"label":"Working Pressure","value":"250 Bar (Test 350 Bar)"},{"label":"Rod Surface Finish","value":"Hard Chrome 25-30 µm (Ra 0.15 µm)"},{"label":"Barrel Material","value":"ST52 / E355 Cold Drawn Honed"},{"label":"Mounting Options","value":"Front Flange, Trunnion, Clevis, Foot"},{"label":"Temperature Range","value":"-25°C to +90°C"}]'::jsonb,
  '["Metal Stamping & Hydraulic Forging Presses","Civil Infrastructure & Dam Gates","Heavy Scrap Metal Balers & Compactors","Offshore & Marine Lifting Cranes"]'::jsonb,
  '["Induction-hardened chrome rod resists side-impact deflection","Dual polyurethane gland step-seals prevent external weeping","Adjustable end-position progressive cushioning for impact absorption","Tested 100% via hydrostatic pressure schedule prior to shipment"]'::jsonb,
  '["STEP AP242","Parasolid .x_t","AutoCAD 2D DWG","3D PDF"]'::jsonb,
  true, 1
),
(
  'vt-rt-8s',
  'Precision Cam Rotary Indexing Table',
  'Special Purpose Machines',
  'High-accuracy globoidal cam indexing table designed for automated multi-station assembly, drilling, and robotic lines.',
  'The VT-RT series provides high mechanical repeatability and smooth acceleration curves without backlash. Engineered with a hardened and ground globoidal cam engaging preloaded needle-bearing cam followers, it converts uniform input shaft rotation into intermittent index motion for multi-station assembly carousels.',
  'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581093588401-fbb62a02f120?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Station Configs","value":"4, 6, 8, 12, 16 Stops"},{"label":"Indexing Accuracy","value":"± 15 Arc Seconds"},{"label":"Dial Plate Capacity","value":"Ø 500 mm to Ø 1,400 mm"},{"label":"Max Dynamic Payload","value":"Up to 600 kg (balanced)"},{"label":"Cycle Speed","value":"1.5 to 4.0 sec/index"},{"label":"Drive Compatibility","value":"SEW / Bonfiglioli Servo or Brake Motor"},{"label":"Housing","value":"Heavy-wall Grey Cast Iron FC25"}]'::jsonb,
  '["Automotive Multi-Station Component Assembly","Pharmaceutical Rotary Packaging & Capping","Robotic Fixture Turntables & Welding Cells","Automatic Multi-Spindle Drilling & Tapping"]'::jsonb,
  '["Zero-backlash globoidal cam mechanism for prolonged precision life","Cast iron housing dampens high-frequency indexing vibrations","Direct central hollow-shaft option for pneumatic and sensor harness routing","Splash-lubricated internal sump requires minimal maintenance"]'::jsonb,
  '["STEP AP242","SolidWorks .sldasm","Autodesk Inventor","AutoCAD DWG"]'::jsonb,
  true, 2
),
(
  'vt-pgb-12k',
  'High-Torque Planetary Reduction Gearbox',
  'Power Transmission',
  'Robust multi-stage planetary gearbox engineered for extreme-duty industrial material handling, mining, and winches.',
  'Engineered for high power density within compact envelope constraints, the VT-PGB series planetary gearboxes feature case-hardened and ground sun and planet gears (18CrNiMo7-6) mounted inside ductile iron housing structures. The multi-planet carrier architecture distributes torque equally across sun gears, achieving up to 96% efficiency per stage.',
  'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Output Torque","value":"2,800 Nm to 48,000 Nm"},{"label":"Reduction Ratios","value":"3.5:1 to 450:1 (1 to 4 Stages)"},{"label":"Gear Material","value":"18CrNiMo7-6 Case-Hardened"},{"label":"Housing Grade","value":"Ductile Iron GGG-40 / EN-GJS-400"},{"label":"Backlash","value":"Standard < 8 arcmin (Low < 3 arcmin)"},{"label":"Stage Efficiency","value":"96% per stage"},{"label":"Input Configurations","value":"IEC Motor Flange, Splined, Keyed"}]'::jsonb,
  '["Industrial Bulk Material Handling Conveyors","Heavy Concrete & Chemical Mixer Agitators","Mining Sizers, Ball Mills & Crushers","Offshore Winch & Crane Slewing Drives"]'::jsonb,
  '["Crowned gear tooth geometry for optimal flank contact under deflection","Taper roller bearings on output shaft resist extreme axial & radial loads","High thermal capacity casing with optional cooling coil integration","100% end-of-line spin tested with vibration FFT analysis"]'::jsonb,
  '["STEP AP242","Parasolid","IGES","3D PDF"]'::jsonb,
  true, 3
),
(
  'vt-hmb-18',
  'Custom CNC-Milled Hydraulic Manifold Block',
  'Hydraulic Systems',
  'Monoblock hydraulic distribution manifold with integrated cavity routing for high-pressure industrial systems.',
  'Our custom hydraulic manifold blocks replace complex, leak-prone pipe networks with a compact, unified distribution module. Milled from certified ductile iron or aerospace aluminium blocks, each manifold incorporates cross-drilled flow galleries designed to minimize laminar turbulence and fluid velocity pressure drops.',
  'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581093588401-fbb62a02f120?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Rated Pressure","value":"350 Bar (Aluminium 210 Bar)"},{"label":"Flow Capacity","value":"Up to 300 L/min"},{"label":"Standard Cavities","value":"Sun, Rexroth, HydraForce Standard"},{"label":"Port Connections","value":"BSPP ISO 1179-1 / SAE J1926-1"},{"label":"Internal Cleanliness","value":"ISO 4406 Class 16/14/11"},{"label":"Surface Coating","value":"Electroless Nickel / Black Phosphate"},{"label":"Block Material","value":"Ductile Iron 65-45-12 / Al 6061-T6"}]'::jsonb,
  '["Mobile Construction Machinery Powerpacks","Industrial Injection Molding Clamp Units","High-Pressure Lubrication & Cooling Rigs","CNC Machine Tool Hydraulic Power Units (HPU)"]'::jsonb,
  '["Zero cross-channel breakout guaranteed by 3D CAD clearance verification","Ultrasonically deburred and flushed in dedicated cleanroom tank","Plugs with Viton O-rings pre-torqued and pressure tested","Laser-etched port markings (P, T, A, B, G) for straightforward field hookup"]'::jsonb,
  '["STEP AP242","AutoCAD DWG Layout","3D PDF","Hydraulic Schematic PDF"]'::jsonb,
  true, 4
),
(
  'vt-imp-450',
  '5-Axis CNC Milled Aerodynamic Impeller',
  'Precision Components',
  'High-speed precision impeller with 3D twisted aerodynamic blades for compressors, turbines, and centrifugal equipment.',
  'Precision machined directly from solid billet forging using continuous 5-axis CNC machining centers, the VT-IMP series eliminates structural weaknesses found in cast impellers. Blade profiles undergo computational aerodynamic verification for optimal pressure ratios, and finished units are dynamically balanced to ISO 1940 Grade G1.0.',
  'https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Diameter Range","value":"Ø 120 mm to Ø 550 mm"},{"label":"Rotational Speed","value":"Up to 45,000 RPM"},{"label":"Balancing Quality","value":"ISO 1940 Grade G1.0 / G0.4"},{"label":"Material Options","value":"Al 7075-T6 / SS 316L / Titanium Gr 5"},{"label":"Surface Roughness","value":"Ra 0.6 µm (Blades) / Ra 0.4 µm (Bore)"},{"label":"Bore Tolerance","value":"ISO H6 Precision Bore with Keyway"},{"label":"Inspection","value":"CMM 3D Coordinate Report Included"}]'::jsonb,
  '["Industrial Centrifugal Compressors & Blowers","Turbine Expander Systems & Turbochargers","Chemical & Slurry Centrifugal Pumps","Aerospace Ventilation & Environmental Control"]'::jsonb,
  '["Machined from solid forged billet for superior fatigue and burst strength","Complex 3D ruled and free-form blade profiles with G2 curvature continuity","Non-destructive testing (NDT) dye-penetrant inspection verified","Supplied with certified dynamic balancing report certificate"]'::jsonb,
  '["STEP AP242","Siemens NX .prt","IGES","Inspection CMM Data"]'::jsonb,
  true, 5
),
(
  'vt-pbh-08',
  'Heavy-Duty Split Pillow Block Bearing Housing',
  'Industrial Components',
  'Standardized two-piece modular bearing housing designed for heavy rotating industrial shafts under severe vibration.',
  'The VT-PBH series split bearing housings are engineered to safeguard spherical roller bearings in heavy industrial environments. Built with high-strength ductile iron bases, reinforced cap ribs, and integrated labyrinth seals, they prevent lubricant escape and particulate contamination in dusty or wet operational environments.',
  'https://images.unsplash.com/photo-1581092795360-fd1ca04f0952?auto=format&fit=crop&w=1000&q=80',
  '["https://images.unsplash.com/photo-1581092795360-fd1ca04f0952?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80","https://images.unsplash.com/photo-1581092162384-8987c1d64718?auto=format&fit=crop&w=1200&q=80"]'::jsonb,
  '[{"label":"Shaft Diameters","value":"Ø 40 mm to Ø 160 mm"},{"label":"Housing Grade","value":"EN-GJS-400 / Cast Steel GS-45"},{"label":"Sealing Types","value":"Labyrinth, V-Ring, Felt Seals"},{"label":"Lubrication","value":"Grease Relubrication / Oil Bath"},{"label":"Mounting","value":"2-Bolt & 4-Bolt Base Flange"},{"label":"Dimensional Standard","value":"ISO 113 Series Compatible"},{"label":"Operating Temp","value":"-30°C to +130°C"}]'::jsonb,
  '["Bulk Cement Plant Clinker Conveyors","Quarry Vibrating Screens & Jaw Crushers","Industrial Ventilators & Induced Draft Fans","Pulp & Paper Processing Roller Drives"]'::jsonb,
  '["Two-piece split construction enables fast bearing inspection and replacement","Ductile iron cap ribs prevent bore distortion under extreme radial loading","Precision-machined bearing seat bore (ISO H7) prevents outer-ring creep","Grease relief drain port avoids over-greasing hydraulic pressure build-up"]'::jsonb,
  '["STEP AP242","AutoCAD 2D DWG","SolidWorks Part","3D PDF"]'::jsonb,
  true, 6
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.services (
  id, title, short_description, full_description, icon_name, image,
  features, deliverables, tools_used, turnaround_estimate, sort_order
)
VALUES
(
  '3d-modeling',
  '3D Modeling',
  'Professional 3D modelling of mechanical components, assemblies and industrial equipment.',
  'Our 3D modeling service delivers high-fidelity parametric solid and surface models tailored for mechanical engineering, manufacturing evaluation, and prototyping. We construct detailed part models and complex multi-component assemblies with precise tolerances, mass property analysis, and kinematic motion verification.',
  'Box',
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
  '["Parametric solid & complex surface modeling","Multi-body assembly design & interference checking","Finite element analysis (FEA) mesh-ready geometry","Exploded view creation and technical assembly documentation"]'::jsonb,
  '["Native CAD files (SolidWorks, Creo, Inventor)","Universal interchange files (STEP, IGES, Parasolid X_T)","3D PDF for non-CAD stakeholder review","Mass properties and bill of materials (BOM)"]'::jsonb,
  '["SolidWorks","PTC Creo","Autodesk Inventor","Siemens NX"]'::jsonb,
  '3-7 Business Days (based on assembly complexity)',
  1
),
(
  'drawing-modification',
  'Drawing Modification',
  'Modification, updating and optimization of existing mechanical engineering drawings.',
  'We revise legacy 2D blueprints, redlined engineering changes, and outdated drafting files to comply with modern ASME Y14.5 or ISO drafting standards. Our team eliminates drafting ambiguities, integrates geometric dimensioning and tolerancing (GD&T), and optimizes drawing layouts for modern production floors.',
  'FilePenLine',
  'https://images.unsplash.com/photo-1581093588401-fbb62a02f120?auto=format&fit=crop&w=800&q=80',
  '["Engineering Change Order (ECO/ECN) incorporation","2D to 3D associative model-to-drawing synchronization","GD&T tolerance stack-up and precision detailing","Legacy scanned paper blueprint digitizing and conversion"]'::jsonb,
  '["High-resolution vector PDFs with searchable text","Production-ready AutoCAD DWG & DXF files","Detailed revision history log and redline markup review","Updated Bill of Materials (BOM) & title blocks"]'::jsonb,
  '["AutoCAD Mechanical","DraftSight","SolidWorks Drafting","BricsCAD"]'::jsonb,
  '2-4 Business Days',
  2
),
(
  'step-file-generation',
  'STEP File Generation for CNC & VMC',
  'Accurate 3D STEP file preparation for CNC and VMC manufacturing workflows.',
  'Flawless CAM machining requires clean, watertight 3D geometries without gaps, inverted normals, or self-intersecting surfaces. We generate and validate industry-standard STEP (AP203, AP214, AP242) and neutral machining files directly compatible with 3-axis, 4-axis, and 5-axis CNC & VMC machining centers.',
  'Cpu',
  'https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?auto=format&fit=crop&w=800&q=80',
  '["Watertight geometry inspection and surface healing","Machining orientation setup and tool access verification","Direct compatibility testing with Mastercam, Siemens NX CAM & Fusion 360","Toleranced model data export preserving critical datum structures"]'::jsonb,
  '["STEP AP214 / AP242 with PMI annotations","IGES / Parasolid (.x_t) backup geometry","Machining setup reference sheet with critical datum callouts","Coordinate system zero-point alignment report"]'::jsonb,
  '["Siemens NX","SolidWorks","Mastercam","Rhino 3D"]'::jsonb,
  '1-3 Business Days',
  3
),
(
  'spm-design',
  'Special Purpose Machine Design',
  'Custom mechanical design solutions for special purpose machines and industrial applications.',
  'Custom industrial machines require engineering tailored to specific factory processes. We conceptualize, engineer, and detail custom Special Purpose Machines (SPMs)—including indexing tables, automated feeding mechanisms, pressing fixtures, and material handling systems engineered for high duty cycles and safety compliance.',
  'Cog',
  'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=800&q=80',
  '["Concept development and kinematic cycle-time calculation","Structural frame FEA analysis and deflection verification","Pneumatic, hydraulic, and electromechanical drive sizing","Turnkey manufacturing drawings with fabrication tolerances"]'::jsonb,
  '["Complete 3D master assembly and sub-assemblies","Full manufacturing drawing packet (welding, machining, sheet metal)","Commercial parts catalog sourcing BOM (motors, bearings, actuators)","Operator maintenance and assembly manual package"]'::jsonb,
  '["SolidWorks Machine Design","Autodesk Inventor","ANSYS Mechanical","MathCAD"]'::jsonb,
  '2-6 Weeks (depending on scope)',
  4
),
(
  'hydraulic-solutions',
  'Hydraulic Cylinder Maintenance Solutions',
  'Engineering support and maintenance solutions for hydraulic cylinder systems.',
  'We provide comprehensive mechanical engineering evaluations for industrial hydraulic cylinders, heavy equipment rams, and custom hydraulic actuators. Our support encompasses seal failure analysis, rod buckling and barrel wall thickness recalculations, re-engineering for extended duty life, and precise replacement part drawings.',
  'Activity',
  'https://images.unsplash.com/photo-1581092162384-8987c1d64718?auto=format&fit=crop&w=800&q=80',
  '["Cylinder barrel bursting pressure and stress calculations","Piston rod buckling analysis under high compressive load","Seal selection and gland groove geometry optimization","Refurbishment drawings for honed tubes, chrome rods, and end glands"]'::jsonb,
  '["Cylinder rebuild & maintenance engineering assessment report","Machining drawings for custom rod ends, caps, and ports","Standardized seal kit bill of materials","Testing protocol specifications (hydrostatic pressure test)"]'::jsonb,
  '["AutoCAD","SolidWorks Simulation","Fluid Power Engineering Tools","MathCAD"]'::jsonb,
  '3-7 Business Days',
  5
),
(
  'standardization-parts',
  'Standardization of Parts',
  'Standardization of mechanical components, drawings and engineering specifications.',
  'Eliminate part redundancy, lower procurement costs, and accelerate engineering turnaround by establishing a unified component library. We audit your existing hardware and custom component inventory to formulate standardized drawing templates, modular part families, and centralized engineering classification systems.',
  'Layers',
  'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=800&q=80',
  '["Part consolidation and redundant component elimination","Creation of parametric configuration tables and design tables","Company-wide title block and drafting standard manual setup","Fastener, bearing, fitting, and raw material standardization"]'::jsonb,
  '["Standardized CAD component library & design tables","Standard engineering specification guide (PDF handbook)","Preferred parts catalog for mechanical design teams","Clean ERP/PDM-ready item numbering taxonomy"]'::jsonb,
  '["SolidWorks PDM / Toolbox","Autodesk Vault","Excel Automation","AutoCAD Standards"]'::jsonb,
  '1-3 Weeks',
  6
)
ON CONFLICT (id) DO NOTHING;
