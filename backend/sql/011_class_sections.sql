-- =========================================================================
-- 011_class_sections.sql
--
-- A school can have more than one section of the same standard (Maneklal
-- Mehta: Jr KG A and B, Sr KG A, B and C). Each section is its own class
-- row with its own children. The standard stays in classes.name
-- ('Junior KG' / 'Senior KG', an ENUM, used for the reports and counts),
-- and the new classes.section column says which section it is ('A', 'B', 'C').
--
-- ONE LOGIN PER SECTION: each section has its own teacher. Jr KG has two
-- teachers (A, B) and Sr KG has three (A, B, C). The new sections are
-- created with NO teacher; their logins are added afterwards on the bulk
-- class-accounts page (one email per section, linked to that class).
--
-- Safe to run twice. Nothing is deleted. Take a backup first.
-- Run on aarambh_lms_test first, then aarambh_lms.
--
-- Maneklal Mehta class ids come from 005_class_standards_and_logins.sql:
--   73 = Junior KG (Min 87), 74 = Senior KG (Min 88).
-- =========================================================================

-- 1. The new column. Run this line ONCE (it fails if the column already exists).
ALTER TABLE classes ADD COLUMN section VARCHAR(5) NOT NULL DEFAULT '' AFTER name;

-- 2. Existing Maneklal classes become Division A of their standard
UPDATE classes SET section = 'A' WHERE id IN (73, 74) AND section = '';

-- 3. The other sections, each with NO teacher yet (teacher added afterwards).
--    Each is added only if that school does not already have it.
SET @msch = (SELECT school_id FROM classes WHERE id = 73);
SET @jrB  = (SELECT COUNT(*) FROM classes WHERE school_id = @msch AND name = 'Junior KG' AND section = 'B');
SET @srB  = (SELECT COUNT(*) FROM classes WHERE school_id = @msch AND name = 'Senior KG' AND section = 'B');
SET @srC  = (SELECT COUNT(*) FROM classes WHERE school_id = @msch AND name = 'Senior KG' AND section = 'C');

INSERT INTO classes (school_id, name, section, teacher_user_id)
SELECT @msch, 'Junior KG', 'B', NULL FROM DUAL WHERE @jrB = 0;

INSERT INTO classes (school_id, name, section, teacher_user_id)
SELECT @msch, 'Senior KG', 'B', NULL FROM DUAL WHERE @srB = 0;

INSERT INTO classes (school_id, name, section, teacher_user_id)
SELECT @msch, 'Senior KG', 'C', NULL FROM DUAL WHERE @srC = 0;

-- 4. Check: five Maneklal classes. Jr KG A (87) and Sr KG A (88) keep their
--    logins; B and C show NULL until their teachers' logins are added.
SELECT id, name, section, teacher_user_id FROM classes WHERE school_id = @msch ORDER BY name, section;
