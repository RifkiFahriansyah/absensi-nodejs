-- Absensi Database Schema
-- Compatible with the Laravel migrations

CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `email_verified_at` TIMESTAMP NULL DEFAULT NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('boss', 'employee') NOT NULL DEFAULT 'employee',
  `phone` VARCHAR(20) NULL DEFAULT NULL,
  `remember_token` VARCHAR(100) NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendances` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `date` DATE NOT NULL,
  `check_in` TIME NULL DEFAULT NULL,
  `check_out` TIME NULL DEFAULT NULL,
  `check_in_lat` DECIMAL(10,7) NULL DEFAULT NULL,
  `check_in_long` DECIMAL(10,7) NULL DEFAULT NULL,
  `check_out_lat` DECIMAL(10,7) NULL DEFAULT NULL,
  `check_out_long` DECIMAL(10,7) NULL DEFAULT NULL,
  `check_in_photo` LONGTEXT NULL DEFAULT NULL,
  `check_out_photo` LONGTEXT NULL DEFAULT NULL,
  `status` ENUM('hadir', 'telat') NOT NULL DEFAULT 'hadir',
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `attendances_user_date_unique` (`user_id`, `date`),
  CONSTRAINT `attendances_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leaves` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `reason` TEXT NOT NULL,
  `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `leaves_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `office_lat` DECIMAL(10,7) NOT NULL DEFAULT -6.2000000,
  `office_long` DECIMAL(10,7) NOT NULL DEFAULT 106.8166670,
  `radius_meter` INT NOT NULL DEFAULT 75,
  `work_start` TIME NOT NULL DEFAULT '08:00:00',
  `late_tolerance_minutes` INT NOT NULL DEFAULT 15,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert default settings row
INSERT IGNORE INTO `settings` (`id`, `office_lat`, `office_long`, `radius_meter`, `work_start`, `late_tolerance_minutes`, `created_at`, `updated_at`)
VALUES (1, -6.2000000, 106.8166670, 75, '08:00:00', 15, NOW(), NOW());
