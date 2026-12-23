-- ============================================================================
-- DOUBT BRIDGE - Reference SQL Seed (Subjects)
-- Note: For full demo data with securely bcrypt-hashed demo accounts,
-- realistic student/teacher doubts, sessions, attendance, and notifications
-- with dates anchored to today in Asia/Kolkata, run:
--   python backend/seed_db.py
-- ============================================================================

USE doubt_bridge;

INSERT INTO subjects (name, slug, description, color_hex, icon_name, default_topics_json, pending_alert_threshold)
VALUES
  ('Mathematics', 'mathematics', 'Algebra, Calculus, Trigonometry, Vectors, Matrices, Differential Equations, and Probability.', '#2563EB', 'Calculator',
   JSON_ARRAY('Differentiation', 'Integration', 'Differential Equations', 'Matrices & Determinants', 'Trigonometry', 'Probability', 'Vectors & 3D Geometry', 'Complex Numbers', 'Sequences & Series'), 10),
  ('Physics', 'physics', 'Mechanics, Thermodynamics, Electromagnetism, Optics, Waves, and Modern Physics.', '#0EA5E9', 'Atom',
   JSON_ARRAY('Kinematics', 'Laws of Motion', 'Work, Energy & Power', 'Rotational Motion', 'Thermodynamics', 'Electrostatics', 'Current Electricity', 'Ray Optics', 'Quantum Physics'), 10),
  ('Chemistry', 'chemistry', 'Physical, Organic, and Inorganic Chemistry concepts, reactions, and stoichiometry.', '#0284C7', 'FlaskConical',
   JSON_ARRAY('Atomic Structure', 'Chemical Bonding', 'Thermodynamics & Equilibrium', 'Electrochemistry', 'Organic Reaction Mechanisms', 'Hydrocarbons', 'Coordination Compounds', 'Acids, Bases & Salts'), 10),
  ('Biology', 'biology', 'Cell Biology, Genetics, Human Physiology, Plant Physiology, Ecology, and Biotechnology.', '#0891B2', 'Dna',
   JSON_ARRAY('Cell Structure & Division', 'Genetics & Inheritance', 'Molecular Basis of Inheritance', 'Human Physiology', 'Plant Physiology', 'Ecology & Environment', 'Biotechnology', 'Evolution'), 10)
ON DUPLICATE KEY UPDATE
  description = VALUES(description),
  default_topics_json = VALUES(default_topics_json);
