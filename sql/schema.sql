CREATE DATABASE IF NOT EXISTS drivedrop CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE drivedrop;

CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS collections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  drive_folder_id VARCHAR(100) NOT NULL,
  create_uploader_subfolder BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_types VARCHAR(255) NOT NULL DEFAULT 'jpg,jpeg,png,webp,pdf',
  max_file_mb INT NOT NULL DEFAULT 10,
  max_files_per_user INT NOT NULL DEFAULT 10,
  expires_at DATETIME NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (admin_id) REFERENCES admins(id)
);

CREATE TABLE IF NOT EXISTS upload_links (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  token VARCHAR(32) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uploader_folders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  uploader_name VARCHAR(100) NOT NULL,
  drive_folder_id VARCHAR(100) NOT NULL,
  UNIQUE KEY uq_collection_name (collection_id, uploader_name),
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS uploads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  collection_id INT NOT NULL,
  uploader_name VARCHAR(100) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100),
  size_bytes BIGINT,
  drive_file_id VARCHAR(100) NOT NULL,
  ip_address VARCHAR(45),
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (collection_id) REFERENCES collections(id) ON DELETE CASCADE,
  INDEX idx_collection (collection_id),
  INDEX idx_uploader (collection_id, uploader_name)
);
