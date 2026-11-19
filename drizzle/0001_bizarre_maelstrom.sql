CREATE TABLE `audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actorUserId` int,
	`action` varchar(80) NOT NULL,
	`entity` varchar(80) NOT NULL,
	`entityId` int,
	`details` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `incidents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`pointId` int NOT NULL,
	`category` varchar(80) NOT NULL,
	`description` text NOT NULL,
	`contactOptional` varchar(180),
	`state` enum('PENDENTE_DE_VERIFICACAO','EM_ANALISE','CONFIRMADA','ENCAMINHADA','RESOLVIDA','REJEITADA','FECHADA') NOT NULL DEFAULT 'PENDENTE_DE_VERIFICACAO',
	`verifiedBy` int,
	`verifiedAt` timestamp,
	`assignedTo` int,
	`resolutionNote` text,
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `incidents_id` PRIMARY KEY(`id`),
	CONSTRAINT `incidents_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `maintenances` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pointId` int NOT NULL,
	`incidentId` int,
	`technicianId` int,
	`state` enum('PLANEADA','ATRIBUIDA','EM_CURSO','CONCLUIDA','CANCELADA') NOT NULL DEFAULT 'PLANEADA',
	`descriptionWork` text,
	`result` text,
	`plannedDate` date,
	`startedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `maintenances_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `state_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`entityType` varchar(40) NOT NULL,
	`entityId` int NOT NULL,
	`previousState` varchar(60),
	`newState` varchar(60) NOT NULL,
	`observation` text,
	`changedBy` int,
	`changedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `state_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `water_points` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(255) NOT NULL,
	`type` varchar(120) NOT NULL,
	`description` text,
	`municipality` varchar(120) NOT NULL,
	`province` varchar(120) NOT NULL,
	`community` varchar(160),
	`locationLabel` varchar(255),
	`latitude` decimal(10,7),
	`longitude` decimal(10,7),
	`state` enum('OPERACIONAL','INDISPONIVEL','EM_MANUTENCAO','NAO_VERIFICADO','DESACTIVADO') NOT NULL DEFAULT 'NAO_VERIFICADO',
	`sourceType` enum('public_source','field_verified','community_report','demo') NOT NULL,
	`sourceName` varchar(180) NOT NULL,
	`sourceUrl` varchar(500) NOT NULL,
	`sourceRecordId` varchar(160) NOT NULL,
	`sourceUpdatedAt` timestamp,
	`lastVerifiedAt` timestamp,
	`isDemo` boolean NOT NULL DEFAULT false,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `water_points_id` PRIMARY KEY(`id`),
	CONSTRAINT `water_points_code_unique` UNIQUE(`code`),
	CONSTRAINT `water_points_sourceRecordId_unique` UNIQUE(`sourceRecordId`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','technician') NOT NULL DEFAULT 'user';--> statement-breakpoint
CREATE INDEX `incidents_point_idx` ON `incidents` (`pointId`);--> statement-breakpoint
CREATE INDEX `incidents_state_idx` ON `incidents` (`state`);--> statement-breakpoint
CREATE INDEX `maintenances_point_idx` ON `maintenances` (`pointId`);--> statement-breakpoint
CREATE INDEX `maintenances_state_idx` ON `maintenances` (`state`);--> statement-breakpoint
CREATE INDEX `state_history_entity_idx` ON `state_history` (`entityType`,`entityId`);--> statement-breakpoint
CREATE INDEX `water_points_source_idx` ON `water_points` (`sourceType`);--> statement-breakpoint
CREATE INDEX `water_points_municipality_idx` ON `water_points` (`municipality`);