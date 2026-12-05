-- Preserve authorship when a faculty profile is removed from the active database.
CREATE TABLE publications_new (id INTEGER PRIMARY KEY, faculty_id INTEGER REFERENCES faculty(id), project_id INTEGER REFERENCES research_projects(id), title TEXT NOT NULL, journal TEXT NOT NULL, published_on TEXT NOT NULL, fictional INTEGER NOT NULL DEFAULT 1 CHECK(fictional=1), author_name TEXT NOT NULL DEFAULT '');
INSERT INTO publications_new(id,faculty_id,project_id,title,journal,published_on,fictional,author_name)
SELECT p.id,p.faculty_id,p.project_id,p.title,p.journal,p.published_on,p.fictional,f.name FROM publications p JOIN faculty f ON f.id=p.faculty_id;
DROP TABLE publications;
ALTER TABLE publications_new RENAME TO publications;
INSERT INTO schema_migrations(version) VALUES(2);
