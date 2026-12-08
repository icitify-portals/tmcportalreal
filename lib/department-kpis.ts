export interface DepartmentKpiCriterion {
  key: string
  label: string
  description?: string
}

export const DEFAULT_DEPARTMENT_KPIS: DepartmentKpiCriterion[] = [
  {
    key: "efficiency",
    label: "Efficiency & Timeliness",
    description: "Punctuality, readiness, and turnaround speed",
  },
  {
    key: "service",
    label: "Service Delivery Quality",
    description: "Quality, accuracy, and reliability of deliverables",
  },
  {
    key: "conduct",
    label: "Conduct & Courtesy",
    description: "Interpersonal manners, Islamic etiquette, and responsiveness",
  },
  {
    key: "impact",
    label: "Overall Impact",
    description: "General contribution to delegate comfort and camp success",
  },
]

export const DEPARTMENT_KPI_PRESETS: Record<string, DepartmentKpiCriterion[]> = {
  WELFARE: [
    { key: "food_quality", label: "Food Quality & Taste", description: "Nutritional quality, taste, and preparation standard" },
    { key: "meal_timeliness", label: "Meal Serving Timeliness", description: "Adherence to breakfast, lunch, and dinner timetable" },
    { key: "hygiene", label: "Kitchen Hygiene & Sanitation", description: "Cleanliness of serving points, utensils, and food handlers" },
    { key: "portion_sufficiency", label: "Portion Sufficiency & Queue Order", description: "Adequacy of portions and smooth queue coordination" },
  ],
  SECURITY: [
    { key: "gate_control", label: "Gate & Access Control", description: "Strict verification of delegates, visitors, and gate passes" },
    { key: "patrol_visibility", label: "Camp Patrol & Visibility", description: "Active security presence day and night across camp zones" },
    { key: "curfew_enforcement", label: "7 PM Curfew & Order Enforcement", description: "Timely clearance of day visitors and camp discipline" },
    { key: "courtesy", label: "Firmness with Islamic Courtesy", description: "Polite, calm, and respectful handling of delegates and guests" },
  ],
  ACCOMMODATION: [
    { key: "room_allocation", label: "Check-In & Room Allocation Speed", description: "Smooth and organized hostel/room assignment" },
    { key: "cleanliness", label: "Hostel & Restroom Cleanliness", description: "Sanitation of sleeping areas, toilets, and water supply" },
    { key: "comfort_safety", label: "Comfort, Ventilation & Lighting", description: "Adequate lighting, ventilation, and sleeping arrangements" },
    { key: "issue_response", label: "Maintenance Response Speed", description: "Quick resolution of accommodation complaints" },
  ],
  MEDICAL: [
    { key: "response_speed", label: "Emergency Response Time", description: "Speed of attending to urgent medical needs" },
    { key: "drug_availability", label: "First-Aid & Drug Availability", description: "Availability of essential medications and supplies" },
    { key: "professionalism", label: "Clinical Professionalism & Care", description: "Empathy, confidentiality, and medical competence" },
    { key: "sanitation", label: "Sickbay Cleanliness", description: "Clean and reassuring medical post environment" },
  ],
  DAWAH: [
    { key: "topic_relevance", label: "Topic Relevance & Depth", description: "Spiritual and intellectual impact of lectures and workshops" },
    { key: "time_management", label: "Session Time Management", description: "Starting and ending lectures strictly on schedule" },
    { key: "speaker_coord", label: "Speaker & Resource Coordination", description: "Preparedness of speakers, moderators, and materials" },
    { key: "engagement", label: "Delegate Engagement & Q&A", description: "Interactive participation and clarity of answers" },
  ],
  MEDIA_IT: [
    { key: "audio_visual", label: "Audio & Projection Clarity", description: "Clear sound system, microphones, and visual displays" },
    { key: "live_streaming", label: "Live Stream & Virtual Support", description: "Stable online broadcast and virtual delegate experience" },
    { key: "coverage", label: "Photography & Publicity Coverage", description: "Timely updates, photos, and programme announcements" },
    { key: "portal_support", label: "Portal & Tech Support", description: "Quick help with registration, QR check-in, and portal tools" },
  ],
  LOGISTICS: [
    { key: "venue_readiness", label: "Hall & Venue Setup Readiness", description: "Seating, signage, and venue preparation before sessions" },
    { key: "power_water", label: "Power & Water Supply Reliability", description: "Consistent electricity, backup generators, and water" },
    { key: "transport", label: "Transport & Movement Coordination", description: "Timely shuttle/vehicle logistics for guests and supplies" },
    { key: "resource_delivery", label: "Materials & Equipment Delivery", description: "Availability of kits, tags, and operational supplies" },
  ],
}

export function normalizeKpiCriteria(
  raw: unknown
): DepartmentKpiCriterion[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DEPARTMENT_KPIS
  }
  const valid = raw
    .filter(
      (item): item is DepartmentKpiCriterion =>
        !!item &&
        typeof item === "object" &&
        typeof (item as any).label === "string" &&
        (item as any).label.trim().length > 0
    )
    .map((item, idx) => ({
      key:
        typeof item.key === "string" && item.key.trim()
          ? item.key.trim()
          : `kpi_${idx + 1}_${item.label
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "_")
              .slice(0, 24)}`,
      label: item.label.trim(),
      description: typeof item.description === "string" ? item.description.trim() : "",
    }))

  return valid.length > 0 ? valid : DEFAULT_DEPARTMENT_KPIS
}
