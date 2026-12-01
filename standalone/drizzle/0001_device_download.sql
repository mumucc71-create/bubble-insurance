CREATE TABLE operator_device_downloads (
 generation TEXT PRIMARY KEY NOT NULL,
 device_id TEXT NOT NULL,
 owner_subject TEXT NOT NULL,
 downloaded_at INTEGER NOT NULL
);
