import type { PostgrestError } from "@supabase/supabase-js";

export function isMissingTrainingLmsTables(error: PostgrestError | null) {
  if (!error) return false;
  if (error.code === "PGRST205") return true;
  const message = error.message;
  if (message.includes("Could not find a relationship")) return false;
  return (
    message.includes("Could not find the table") ||
    /could not find the ['`]?profiles['`]? table/i.test(message)
  );
}

export function isMissingShiftExchangeTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("shift_exchange_requests") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingShiftPlanTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("shift_plan_items") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingProfessionalServicesTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("professional_service_providers") ||
    error.message.includes("professional_service_reviews") ||
    error.message.includes("professional_service_practitioners") ||
    error.message.includes("Could not find the table") ||
    (error.message.includes("Could not find the") && error.message.includes("column"))
  );
}

export function isMissingAssetsTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("assets") ||
    error.message.includes("asset_inspections") ||
    error.message.includes("equipment_categories") ||
    error.message.includes("equipment_subcategories") ||
    error.message.includes("equipment_category_id") ||
    error.message.includes("equipment_subcategory_id") ||
    error.message.includes("Could not find the table") ||
    (error.message.includes("Could not find the") && error.message.includes("column"))
  );
}

export function isMissingVehicleChecksTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("vehicle_checks") ||
    error.message.includes("vehicle_check_templates") ||
    error.message.includes("vehicle_check_template_items") ||
    error.message.includes("vehicle_check_responses") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingLocationsTable(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("locations") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingEquipmentCategoriesTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("equipment_categories") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingEquipmentSubcategoriesTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("equipment_subcategories") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingMaintenanceSchedulesTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("asset_maintenance_schedules") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingMaintenanceRequestsTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("maintenance_requests") ||
    error.message.includes("assigned_to") ||
    error.message.includes("shop_status") ||
    error.message.includes("shop_notes") ||
    error.message.includes("Could not find the table") ||
    (error.message.includes("Could not find the") && error.message.includes("column"))
  );
}

export function isMissingPersonnelTables(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("personnel_certifications") ||
    error.message.includes("personnel_certification_sections") ||
    error.message.includes("personnel_documents") ||
    error.message.includes("personnel_notes") ||
    error.message.includes("personnel_taskbooks") ||
    error.message.includes("personnel_taskbook_prerequisite_checks") ||
    error.message.includes("personnel_recognitions") ||
    error.message.includes("personnel_languages") ||
    error.message.includes("personnel_qualifications") ||
    error.message.includes("personnel_ems_licenses") ||
    error.message.includes("personnel_ems_clearance_log") ||
    error.message.includes("personnel_private") ||
    error.message.includes("ems_levels") ||
    error.message.includes("ems_clearance_levels") ||
    error.message.includes("ems_cleared_level_id") ||
    error.message.includes("anniversary") ||
    error.message.includes("spouse_name") ||
    error.message.includes("spouse_birthday") ||
    error.message.includes("kids_birthdays") ||
    error.message.includes("home_address") ||
    error.message.includes("emergency_contacts") ||
    error.message.includes("hr_info") ||
    error.message.includes("employee_number") ||
    error.message.includes("Could not find the table") ||
    (error.message.includes("Could not find the") && error.message.includes("column"))
  );
}

export function isMissingTrainingSessionsTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("training_sessions") ||
    error.message.includes("training_session_attendees") ||
    error.message.includes("training_session_files") ||
    error.message.includes("training_session_days") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingTrainingCategoriesTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("training_categories") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingQualificationsTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("qualifications") ?? false) ||
    (error.message?.includes("personnel_qualifications") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingEmsLevelsTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("ems_levels") ?? false) ||
    (error.message?.includes("personnel_ems_licenses") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingEmsClearanceLevelsTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("ems_clearance_levels") ?? false) ||
    (error.message?.includes("ems_cleared_level_id") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingPersonnelRanksTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("personnel_ranks") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingRecognitionAwardsTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("recognition_awards") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingProgramTagDefinitionsTable(
  error: { code?: string; message?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("program_tag_definitions") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingHomeDashboardTables(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("home_dashboard_layouts") ||
    error.message.includes("client_ops_settings") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingUserNavPreferencesTable(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("user_nav_preferences") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingApprovalTrackerTables(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("approval_documents") ||
    error.message.includes("approval_stage_members") ||
    error.message.includes("approval_document_holders") ||
    error.message.includes("approval_document_events") ||
    error.message.includes("approval_committee_members") ||
    error.message.includes("approval_document_committee_votes") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingUpcomingTrainingTables(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.message.includes("upcoming_trainings") ||
    error.message.includes("upcoming_training_ops_members") ||
    error.message.includes("training_attendance_requests") ||
    error.message.includes("training_attendance_request_events") ||
    error.message.includes("Could not find the table")
  );
}

export function isMissingSignageTables(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("signage_integrations") ?? false) ||
    (error.message?.includes("signage_rooms") ?? false) ||
    (error.message?.includes("signage_displays") ?? false) ||
    (error.message?.includes("signage_events") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingStationSuppliesTables(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    (error.message?.includes("station_supply_items") ?? false) ||
    (error.message?.includes("station_supply_devices") ?? false) ||
    (error.message?.includes("station_supply_requests") ?? false) ||
    (error.message?.includes("station_supply_request_lines") ?? false) ||
    (error.message?.includes("Could not find the table") ?? false)
  );
}

export function isMissingRopeInventory(error: PostgrestError | null) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "PGRST204" ||
    error.code === "42703" ||
    error.message.includes("tracks_rope_inventory") ||
    error.message.includes("rope_gear_types") ||
    error.message.includes("rope_gear_categories") ||
    error.message.includes("rope_compartments") ||
    error.message.includes("rope_bags") ||
    error.message.includes("rope_bag_lines") ||
    error.message.includes("rope_placements") ||
    error.message.includes("rope_cache_stock") ||
    error.message.includes("rope_inventory_events") ||
    error.message.includes("rope_audits") ||
    error.message.includes("rope_audit_findings") ||
    error.message.includes("rope_save_audit") ||
    error.message.includes("rope_set_apparatus_tracking") ||
    error.message.includes("rope_set_asset_location") ||
    error.message.includes("Could not find the table") ||
    (error.message.includes("Could not find the") && error.message.includes("column"))
  );
}

export function supabaseErrorMessage(error: PostgrestError) {
  return error.message || `Database error (${error.code})`;
}
