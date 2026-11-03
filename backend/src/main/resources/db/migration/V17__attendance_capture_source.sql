ALTER TABLE attendance ADD COLUMN capture_source VARCHAR(20) NOT NULL DEFAULT 'MANUAL';
ALTER TABLE attendance ADD CONSTRAINT ck_attendance_capture_source
    CHECK (capture_source IN ('MANUAL', 'QR_CAMERA', 'QR_USB_SCANNER'));
