# Industrial Intelligence Platform

## Frontend Technical Specification & Implementation Brief

**Product:** AI-powered Industrial Safety & Ergonomics Intelligence
Platform\
**Version:** 1.0\
**Scope:** Interactive frontend prototype\
**Primary modules:** Workplace Safety and Ergonomics\
**Primary users:** Safety Managers, Facility Supervisors, Operations
Managers, EHS Directors

------------------------------------------------------------------------

# 1. Product Overview

Build a modern industrial intelligence web application that transforms
existing CCTV infrastructure into an intelligent workplace monitoring
and risk analysis platform.

The platform uses AI-powered computer vision models to analyze video
streams from cameras distributed across industrial facilities, identify
predefined situations, classify risk, and generate structured events and
measurements.

The frontend provides a centralized interface for monitoring multiple
facilities, inspecting individual zones, investigating detected events,
and analyzing historical performance.

The platform initially supports two intelligence modules:

1.  **Safety Intelligence:** Detects unsafe situations, workplace
    hazards, accidents, and potentially dangerous behavior.
2.  **Ergonomics Intelligence:** Detects and analyzes ergonomic risks,
    including incorrect posture, unsafe lifting, repetitive movements,
    and prolonged physical exposure.

The architecture and frontend should remain extensible to future
intelligence modules, such as robotics monitoring, equipment monitoring,
operational compliance, and industrial process monitoring.

## 1.1 Core product principles

-   Multi-organization and multi-facility architecture.
-   Facility and zone-oriented navigation.
-   Real-time visibility into monitored environments.
-   AI-generated events and measurements.
-   Video evidence associated with detected events.
-   Historical event investigation.
-   Time-based risk visualization.
-   Performance analytics and reporting.
-   Modular intelligence capabilities.
-   Clear separation between risk severity and AI confidence.
-   Human review and event acknowledgment workflows.

## 1.2 Primary navigation

The application should have a persistent left sidebar containing:

1.  Overview
2.  Real-time Monitoring
3.  Daily Timeline
4.  Events & Investigations
5.  Reports & Analytics
6.  Facilities & Zones
7.  Cameras
8.  Settings

The selected facility should be accessible globally through a facility
selector in the application header.

The user should be able to switch between individual facilities and an
organization-wide overview, depending on permissions.

------------------------------------------------------------------------

# 2. Information Architecture

The platform follows this hierarchy:

``` text
Organization
└── Facilities
    └── Zones
        └── Cameras
            ├── Video Streams
            ├── AI Detections
            ├── Events
            └── Measurements
```

An organization may have multiple facilities. Each facility may contain
multiple zones, and each zone may contain multiple cameras.

The same zone may be monitored by multiple cameras.

Events and measurements must be associated with the relevant
organization, facility, zone, camera, and intelligence module.

## 2.1 Core entities

### Organization

-   `id`
-   `name`
-   `logo`
-   `timezone`
-   `subscription_plan`

### Facility

-   `id`
-   `organization_id`
-   `name`
-   `location`
-   `timezone`
-   `status`
-   `description`

### Zone

-   `id`
-   `facility_id`
-   `name`
-   `description`
-   `floor_or_area`
-   `monitoring_status`
-   `active_modules`

### Camera

-   `id`
-   `zone_id`
-   `name`
-   `camera_identifier`
-   `stream_status`
-   `resolution`
-   `last_seen_at`
-   `enabled_modules`

### Intelligence Module

-   `id`
-   `name`
-   `description`
-   `enabled`
-   `supported_metrics`

### Detection Category

-   `id`
-   `module_id`
-   `name`
-   `description`
-   `severity_configuration`

### Event

-   `id`
-   `organization_id`
-   `facility_id`
-   `zone_id`
-   `camera_id`
-   `module_id`
-   `category_id`
-   `severity`
-   `confidence`
-   `status`
-   `start_timestamp`
-   `end_timestamp`
-   `duration_seconds`
-   `description`
-   `evidence_url`
-   `thumbnail_url`
-   `reviewed_by`

### Measurement

-   `id`
-   `organization_id`
-   `facility_id`
-   `zone_id`
-   `camera_id`
-   `module_id`
-   `metric_id`
-   `timestamp`
-   `value`
-   `unit`
-   `risk_level`

Measurements are particularly important for ergonomics, where exposure
may accumulate over time rather than appear as an isolated event.

------------------------------------------------------------------------

# 3. Risk Classification System

The platform uses four monitoring states.

  -----------------------------------------------------------------------
  State                   Color                   Meaning
  ----------------------- ----------------------- -----------------------
  Normal                  Green                   No relevant risk
                                                  detected with adequate
                                                  monitoring

  Warning                 Yellow                  Potential risk or
                                                  unsafe condition
                                                  detected

  Critical                Red                     Critical risk or
                                                  potentially serious
                                                  incident

  Unavailable             Grey                    Camera offline,
                                                  monitoring disabled, or
                                                  insufficient data
  -----------------------------------------------------------------------

A zone's current status must not be confused with its historical events.
A zone can currently be green while having experienced a red event
earlier in the day.

The interface should separately display:

-   Current zone status.
-   Historical events.
-   Event severity.
-   AI confidence.
-   Monitoring availability.

AI confidence must never be treated as equivalent to risk severity.

Also distinguish the following concepts:

-   **Detection:** A model identifies a potentially relevant visual
    condition.
-   **Event:** One or more detections are grouped into a coherent
    occurrence.
-   **Alert:** An event that requires attention or notification.
-   **Incident:** An event reviewed and confirmed by an authorized
    person.

The frontend should represent event review status independently from
severity.

------------------------------------------------------------------------

# 4. Application Layout

The application should use a desktop-first dashboard layout, optimized
for screens of 1280px and above, while remaining responsive on tablets
and smaller screens.

## 4.1 Global application shell

### Left sidebar

-   Application logo and name.
-   Main navigation.
-   Active navigation indicator.
-   Optional collapse/expand functionality.
-   User profile and settings.

### Top header

-   Current page title.
-   Breadcrumb navigation where applicable.
-   Organization/facility selector.
-   Global date selector when relevant.
-   Notification center.
-   User profile dropdown.

### Main content

-   Page-specific dashboard.
-   Cards, charts, tables, timelines, and media.
-   Consistent spacing and typography.

## 4.2 Design direction

Use a professional industrial SaaS visual language.

Recommended characteristics: - Clean, minimal, enterprise-oriented
design. - Light background. - White cards and subtle borders. - Dark
navy sidebar. - Blue or indigo primary actions. - Green, yellow, red,
and grey risk indicators. - Clear information hierarchy. - Compact but
readable data visualization. - Consistent iconography. - Subtle shadows
and rounded corners.

Avoid excessive gradients, glassmorphism, decorative animations, and
oversized dashboard cards.

The application should feel like a serious operational monitoring tool.

------------------------------------------------------------------------

# 5. Screen One: Real-Time Monitoring

## 5.1 Purpose

Provide a live overview of the current safety and ergonomics conditions
across the selected facility.

The user should immediately understand:

-   Which zones are currently monitored.
-   Which zones are normal.
-   Which zones have potential risks.
-   Which zones have critical incidents.
-   Which cameras are offline.
-   Which events require attention.

This is the primary operational screen.

## 5.2 Header and filters

Display:

-   Page title: **Real-time Monitoring**.
-   Subtitle: Live safety and ergonomics monitoring.
-   Facility selector.
-   Module filter: All Modules, Safety, Ergonomics.
-   View selector: Zones / Cameras.
-   Live connection indicator.
-   Last update timestamp.

Example:

-   Facility: Factory A -- Assembly Plant
-   Module: All Modules
-   View: Zones
-   Status: Live -- Updated 2 seconds ago

Changing the facility or module must update all relevant cards, map
overlays, alerts, and selected details.

## 5.3 Summary KPI cards

Display five summary cards:

### Total Zones

-   Total configured zones.
-   Number currently monitored.

### Normal

-   Number of green zones.
-   Percentage of monitored zones.

### At Risk

-   Number of yellow zones.
-   Percentage of monitored zones.

### Critical

-   Number of red zones.
-   Number of active critical incidents.

### Unavailable

-   Number of grey zones.
-   Offline or unavailable cameras.

All values must be dynamically calculated from the mock dataset.

## 5.4 Facility zone visualization

This is the central visual element of the screen.

Display a facility floor plan or aerial facility image with interactive
zone overlays.

Each zone should be represented by a polygon or rectangular overlay
with:

-   Zone identifier.
-   Zone name.
-   Current status.
-   Optional active event indicator.

Example zones:

-   Z1 -- Raw Materials
-   Z2 -- Assembly
-   Z3 -- Welding
-   Z4 -- Packaging
-   Z5 -- Forklift Area
-   Z6 -- Storage

Zone colors:

-   Green: Normal.
-   Yellow: Potential risk.
-   Red: Critical.
-   Grey: Unavailable.

### Interaction

When the user clicks a zone:

1.  Highlight the selected zone.
2.  Open its detail panel.
3.  Show associated cameras.
4.  Show current status.
5.  Show active events.
6.  Show recent event history.
7.  Provide access to camera footage.

If a realistic floor plan is unavailable, use a stylized interactive
facility map with CSS/SVG overlays. The map must be interactive, not
just an image.

Provide a secondary list or grid view for accessibility and facilities
without a floor plan.

## 5.5 Active alerts panel

Place an alert panel beside the facility visualization.

Display the most recent or highest-priority events.

Each alert should show:

-   Severity indicator.
-   Event category.
-   Module (Safety or Ergonomics).
-   Zone name.
-   Detection time.
-   Duration or ongoing status.
-   Review status.

Sort alerts by priority and recency, with critical unacknowledged events
first.

### Alert interactions

Clicking an alert should:

1.  Select its associated zone.
2.  Open the event detail panel.
3.  Display event metadata.
4.  Show an evidence thumbnail or video preview.
5.  Offer navigation to the full event investigation view.

Provide filters for All, Critical, Warning, Safety, and Ergonomics.

## 5.6 Camera / event detail panel

When an alert or zone is selected, show a contextual panel containing:

-   Camera name and identifier.
-   Zone and facility.
-   Live or recorded video preview.
-   Event category.
-   Severity.
-   AI confidence.
-   Start time and end time.
-   Duration.
-   Short AI-generated description.
-   Review status.

Actions:

-   View Event Details.
-   Open Full Footage.
-   Acknowledge Event.
-   Mark for Investigation.

For a frontend prototype, video can be represented by a local sample
video, a placeholder player, or a static thumbnail with simulated
playback controls. Do not rely on a real camera stream.

## 5.7 Live state behavior

The interface should simulate live updates using a deterministic
mock-data sequence or controlled frontend state.

Examples: - A zone changes from green to yellow. - A new alert
appears. - An event duration increases while ongoing. - A camera becomes
unavailable. - The last-updated timestamp changes.

Use a simulated connection state. Clearly label simulated data as demo
data; do not imply that a real AI inference service or CCTV connection
exists.

------------------------------------------------------------------------

# 6. Screen Two: Daily Timeline

## 6.1 Purpose

Provide a chronological view of safety and ergonomic conditions
throughout a selected day.

The user should quickly identify:

-   Which zones experienced risks.
-   When those risks occurred.
-   How long they lasted.
-   Which risk categories were involved.
-   Which periods require investigation.

The daily timeline is a historical analysis and event-discovery
interface.

## 6.2 Header and filters

Display:

-   Page title: Daily Timeline.
-   Facility selector.
-   Date picker.
-   Module filter: All, Safety, Ergonomics.
-   Optional zone filter.
-   Export action.

Example:

Facility: Factory A -- Assembly Plant\
Date: December 2, 2026\
Module: All Modules

Changing the date, facility, or module must update the timeline and
daily summary.

## 6.3 Timeline matrix

This is the primary visualization.

Use a matrix where:

-   Vertical axis: Facility zones.
-   Horizontal axis: Time intervals throughout the selected day.
-   Cells or event blocks: Risk status during each interval.

Example:

  ----------------------------------------------------------------------------------------
  Zone        08:00   09:00    10:00    11:00   12:00    13:00    14:00    15:00   16:00
  ----------- ------- -------- -------- ------- -------- -------- -------- ------- -------
  Z1 -- Raw   Green   Green    Green    Green   Green    Green    Green    Green   Green
  Materials                                                                        

  Z2 --       Green   Yellow   Yellow   Green   Green    Yellow   Yellow   Green   Green
  Assembly                                                                         

  Z3 --       Green   Green    Green    Green   Green    Green    Green    Green   Green
  Welding                                                                          

  Z4 --       Green   Green    Green    Green   Yellow   Green    Green    Green   Green
  Packaging                                                                        

  Z5 --       Green   Yellow   Yellow   Red     Red      Red      Green    Green   Green
  Forklift                                                                         
  Area                                                                             

  Z6 --       Green   Green    Green    Green   Green    Green    Green    Green   Green
  Storage                                                                          
  ----------------------------------------------------------------------------------------

Use configurable time intervals. A default of 30 or 60 minutes is
appropriate for the initial prototype, but event blocks should retain
their exact start and end timestamps.

Do not represent every second as an individual cell.

### Timeline behavior

-   Hovering a cell or event block displays a tooltip.
-   Clicking a yellow or red event opens its details.
-   Clicking a green interval can show that no relevant event was
    recorded, subject to monitoring coverage.
-   Clicking a zone name opens the zone detail view.
-   Selecting a time range filters the event list.
-   Allow horizontal scrolling or zooming for smaller screens.
-   Provide a legend for all monitoring states.

For ergonomics, the timeline may display exposure intensity or
accumulated exposure duration instead of only discrete events.

For safety, the timeline should emphasize discrete event intervals and
severity.

## 6.4 Daily summary

Display summary cards below or above the timeline:

-   Total events.
-   Green periods or monitored time.
-   Yellow events.
-   Red events.
-   Total unavailable monitoring time.
-   Number of zones affected.

Example:

-   Total Events: 233
-   Normal: 218 intervals
-   Warning: 18 events
-   Critical: 5 events

These are demo values. Ensure percentages and totals are internally
consistent in the actual mock dataset.

## 6.5 Event detail panel

When a user clicks a yellow or red event, open a contextual side panel
or detail drawer.

Show:

### Event identification

-   Event ID.
-   Event category.
-   Module.
-   Severity.
-   Review status.

### Location

-   Facility.
-   Zone.
-   Camera.

### Time information

-   Date.
-   Start timestamp.
-   End timestamp.
-   Duration.

### AI information

-   Confidence score.
-   Detection description.
-   Relevant measurements, if available.

### Evidence

-   Video thumbnail.
-   Simulated video player.
-   Open full footage action.

### Supervisor actions

-   Acknowledge.
-   Mark as under investigation.
-   Confirm incident.
-   Dismiss as false positive.
-   Add notes.

All actions should update the local mock state.

## 6.6 Event investigation interaction

The user should be able to move from the daily timeline to a more
detailed event investigation view.

This view can be implemented as a dedicated page or a larger drawer.

It should provide:

-   Video evidence.
-   Event metadata.
-   Timeline position.
-   Related events in the same zone.
-   Supervisor notes.
-   Review history.

The prototype does not need a real backend, but the navigation and state
transitions must work.

------------------------------------------------------------------------

# 7. Screen Three: Monthly Reports & Analytics

## 7.1 Purpose

Provide a high-level analysis of workplace safety and ergonomics
performance over a selected month.

The screen should help managers answer:

-   Which facilities have the highest risk?
-   Which zones experience the most problems?
-   Which risk categories occur most frequently?
-   At what times do incidents happen?
-   Is performance improving or deteriorating?
-   Are corrective actions producing measurable improvements?

This is the management and decision-support interface.

## 7.2 Header and filters

Display:

-   Page title: Monthly Reports.
-   Facility selector: All Facilities or an individual facility.
-   Month selector.
-   Module filter: All, Safety, Ergonomics.
-   Export report action.

Changing the selected month, facility, or module must update all charts
and KPIs.

## 7.3 Executive KPI cards

Display:

### Overall Safety Performance

An aggregated indicator based on defined and documented metrics.

Do not calculate this as a simple arbitrary percentage of green
detections.

### Total Events

Total events detected during the reporting period.

### Normal / Green

Relevant monitored intervals or exposure time.

### Warning / Yellow

Number of warning events or accumulated warning exposure.

### Critical / Red

Number of critical events or incidents.

### Change vs Previous Period

Display percentage change with clear directionality.

A reduction in incidents may be positive, but increases in detection
coverage can also increase recorded events. Explain comparisons when
necessary.

## 7.4 Risk trend chart

Display a line chart showing the monthly evolution of:

-   Green / normal conditions.
-   Yellow / warning conditions.
-   Red / critical conditions.

Use a consistent time axis.

Allow the user to switch between: - Event counts. - Event rates. -
Exposure duration.

For a meaningful comparison across facilities, normalize using available
denominators such as operating hours or monitored hours.

## 7.5 Zones with highest risk

Display a ranked list of zones with the highest risk exposure.

Each row should include:

-   Zone name.
-   Facility.
-   Risk metric.
-   Relative percentage or rate.
-   Severity indicator.
-   Trend compared with the previous period.

Clicking a row should navigate to the relevant zone or filtered event
list.

Do not rank zones using raw event counts alone when their monitored
hours differ substantially.

## 7.6 Risk distribution

Use a donut chart or equivalent visualization to show the distribution
of green, yellow, and red conditions.

Provide: - Absolute counts. - Percentages. - Reporting period. - Clear
explanation of the denominator.

For example, distinguish between percentage of events and percentage of
monitored time.

These are different measurements.

## 7.7 Top situations detected

Display a ranked list of the most frequent detection categories.

Example:

1.  Improper lifting posture.
2.  Unsafe vehicle operation.
3.  Awkward posture.
4.  Lack of PPE.
5.  Fall / slip risk.

Allow filtering by Safety or Ergonomics.

Each category should display event count, rate, and trend.

## 7.8 Peak risk times

Display a histogram or heatmap showing the times of day when warning and
critical conditions are most frequently detected.

The user should be able to: - Select a day of the week. - Compare
different time periods. - Filter by module. - Click a time range to
inspect corresponding events.

## 7.9 Facility comparison

When All Facilities is selected, show a facility comparison table.

Columns: - Facility. - Monitored zones. - Camera availability. - Total
events. - Critical events. - Warning events. - Normalized risk rate. -
Change from previous month.

Clicking a facility should open its individual report.

## 7.10 Ergonomics-specific analytics

When the Ergonomics module is selected, adapt the reporting dashboard.

Include: - Total ergonomic exposure duration. - Exposure by posture
category. - Repetitive movement frequency. - Zones with highest
ergonomic exposure. - Exposure trends over time. - Distribution by risk
level. - Average exposure duration per monitored hour.

Do not force ergonomics measurements into safety incident metrics.

## 7.11 Safety-specific analytics

When the Safety module is selected, emphasize:

-   Critical incidents.
-   Near-miss events.
-   PPE compliance.
-   Vehicle and pedestrian risks.
-   Falls and hazardous interactions.
-   Repeat incidents by zone.
-   Time to acknowledge and review events.

## 7.12 Export

Provide a functional demo export action.

For the prototype, export the currently selected report data as CSV or
generate a printable report view.

The exported data should reflect the active filters.

------------------------------------------------------------------------

# 8. Event Management and Investigation

Although the three primary dashboard screens are the main focus, include
a basic Events & Investigations page or functional detail view.

This is necessary because users need a way to review and manage detected
events independently of the live and historical dashboards.

## 8.1 Event list

Display a searchable, filterable table.

Columns: - Timestamp. - Facility. - Zone. - Module. - Event category. -
Severity. - Confidence. - Duration. - Review status. - Actions.

Filters: - Date range. - Facility. - Zone. - Module. - Severity. -
Review status. - Event category.

## 8.2 Review workflow

Support the following statuses:

-   New.
-   Acknowledged.
-   Under Investigation.
-   Confirmed.
-   Dismissed / False Positive.
-   Resolved.

The status should not overwrite the event's original severity.

A critical event can be resolved while retaining its critical
classification.

------------------------------------------------------------------------

# 9. Extensible Intelligence Module Architecture

The frontend must not hardcode all application behavior around Safety
alone.

Build the application around configurable intelligence modules.

Initial modules:

### Safety

Example detection categories: - Fall detection. - PPE compliance. -
Unsafe lifting equipment interaction. - Forklift and pedestrian
interaction. - Restricted-zone violations. - Unsafe machinery
interaction.

### Ergonomics

Example measurement categories: - Awkward posture. - Incorrect lifting
posture. - Repetitive movements. - Prolonged bending. - Excessive
reaching. - Ergonomic exposure duration.

### Future modules

Potential future extensions: - Robotics. - Equipment health. -
Operational compliance. - Production process monitoring. - Environmental
monitoring.

Each module should be able to define:

-   Name.
-   Icon.
-   Description.
-   Supported event types.
-   Supported metrics.
-   Risk classifications.
-   Units of measurement.
-   Reporting visualizations.
-   Enabled facilities and zones.

The shared platform should support both discrete events and continuous
measurements.

For example:

-   A fall is a discrete event.
-   Repetitive movement is a time-based measurement.
-   Robot downtime is a machine-state interval.
-   Temperature is a continuous measurement.

Do not assume every future metric uses green/yellow/red classifications.
Allow modules to define their own metric types and visualization
formats.

------------------------------------------------------------------------

# 10. Data Model and Mock Dataset

Implement the frontend with a centralized mock data layer.

Do not hardcode data separately inside individual components.

Suggested mock data:

## 10.1 Organization

-   Industrial Group
-   Timezone: America/New_York

## 10.2 Facilities

1.  Factory A -- Assembly Plant
2.  Distribution Center B
3.  Construction Site C

## 10.3 Factory A zones

1.  Z1 -- Raw Materials
2.  Z2 -- Assembly
3.  Z3 -- Welding
4.  Z4 -- Packaging
5.  Z5 -- Forklift Area
6.  Z6 -- Storage

Create 2--3 cameras per zone.

## 10.4 Sample event records

Include realistic examples:

**Event 1** - Module: Safety - Category: Unsafe vehicle operation -
Zone: Forklift Area - Severity: Critical - Confidence: 96% - Duration:
32 seconds - Status: New

**Event 2** - Module: Ergonomics - Category: Improper lifting posture -
Zone: Assembly - Severity: Warning - Confidence: 91% - Duration: 1
minute 20 seconds - Status: Acknowledged

**Event 3** - Module: Safety - Category: Missing PPE - Zone: Welding -
Severity: Warning - Confidence: 98% - Duration: 45 seconds - Status:
Under Investigation

**Event 4** - Module: Ergonomics - Category: Repetitive movement
exposure - Zone: Packaging - Severity: Warning - Confidence: 88% -
Duration: 12 minutes - Status: New

**Event 5** - Module: Safety - Category: Fall detected - Zone: Storage -
Severity: Critical - Confidence: 97% - Duration: 15 seconds - Status:
Confirmed

Include enough additional events and measurements to make the timeline
and monthly reports meaningful.

Ensure all summary numbers, chart data, event lists, and timeline blocks
are derived consistently from the same mock dataset.

Do not display contradictory totals.

------------------------------------------------------------------------

# 11. Interaction and State Requirements

The prototype must be genuinely interactive.

Implement the following:

  Interaction            Expected behavior
  ---------------------- --------------------------------------------
  Facility selector      Changes active facility and dashboard data
  Module selector        Filters Safety, Ergonomics, or all
  Sidebar navigation     Changes application screen
  Zone selection         Opens zone detail
  Camera selection       Opens camera detail
  Alert selection        Opens event detail
  Timeline cell click    Opens associated event or interval
  Date picker            Updates daily timeline
  Month selector         Updates monthly analytics
  Event filters          Filters the event dataset
  Search                 Searches events, zones, and cameras
  Acknowledge action     Updates event review status
  Resolve action         Updates event review status
  Investigation action   Moves event into investigation
  Export action          Generates filtered CSV or printable report
  Notification action    Opens notification panel
  Live simulation        Updates demo state and timestamps

Use centralized state management appropriate to the chosen frontend
framework.

Keep data structures and business logic separate from visual components.

The UI should handle: - Loading states. - Empty states. - Error
states. - No camera availability. - No events found. - No historical
data. - Missing video evidence. - Responsive layouts.

------------------------------------------------------------------------

# 12. Technical Frontend Recommendations

Use the existing project stack if one is already configured.

If starting from scratch, recommended stack:

-   React.
-   TypeScript.
-   Vite.
-   Tailwind CSS.
-   shadcn/ui.
-   Lucide icons.
-   Recharts for charts.
-   React Router.
-   Zustand or another lightweight state management library.

Alternative stacks are acceptable if they provide equivalent
functionality.

## 12.1 Suggested project structure

``` text
src/
├── app/
│   ├── App.tsx
│   ├── routes.tsx
│   └── providers/
├── components/
│   ├── layout/
│   │   ├── AppSidebar.tsx
│   │   ├── AppHeader.tsx
│   │   └── PageContainer.tsx
│   ├── common/
│   │   ├── StatusBadge.tsx
│   │   ├── MetricCard.tsx
│   │   ├── EmptyState.tsx
│   │   └── DateSelector.tsx
│   ├── maps/
│   │   ├── FacilityMap.tsx
│   │   └── ZoneOverlay.tsx
│   ├── events/
│   │   ├── EventCard.tsx
│   │   ├── EventTable.tsx
│   │   └── EventDetailDrawer.tsx
│   └── charts/
├── features/
│   ├── realtime/
│   │   ├── RealTimePage.tsx
│   │   └── components/
│   ├── timeline/
│   │   ├── DailyTimelinePage.tsx
│   │   └── components/
│   ├── reports/
│   │   ├── MonthlyReportsPage.tsx
│   │   └── components/
│   ├── investigations/
│   └── facilities/
├── data/
│   ├── mock-organizations.ts
│   ├── mock-facilities.ts
│   ├── mock-zones.ts
│   ├── mock-cameras.ts
│   ├── mock-events.ts
│   └── mock-measurements.ts
├── hooks/
├── services/
├── stores/
├── types/
├── utils/
└── styles/
```

This is a suggested organization, not a requirement to reproduce every
folder if the project is smaller.

## 12.2 Reusable components

Create reusable components for:

-   Risk status indicators.
-   Module badges.
-   KPI cards.
-   Facility selectors.
-   Zone selectors.
-   Event cards.
-   Event tables.
-   Event detail drawers.
-   Video preview players.
-   Timeline matrices.
-   Charts.
-   Filter toolbars.
-   Export controls.

Avoid duplicating the same component logic across the three screens.

------------------------------------------------------------------------

# 13. UX and Visual Quality Requirements

The application should look like a production-grade enterprise SaaS
dashboard.

Priorities:

1.  Readability over decoration.
2.  Clear visual hierarchy.
3.  Fast recognition of critical events.
4.  Consistent severity colors.
5.  Consistent interaction patterns.
6.  Minimal navigation friction.
7.  Efficient information density.
8.  Responsive layout.
9.  Clear feedback after user actions.

Use tooltips for technical metrics and ambiguous terminology.

Do not rely on color alone to convey risk. Use text labels and icons
alongside colors.

Avoid using red for ordinary navigation or decorative emphasis because
red should retain its critical-risk meaning.

------------------------------------------------------------------------

# 14. Prototype Boundaries

The coding agent should build a functional frontend prototype, not a
complete AI processing backend.

The following can be simulated:

-   Live camera feeds.
-   AI inference.
-   Real-time events.
-   Camera availability.
-   Event notifications.
-   Video evidence.
-   Historical event data.
-   AI confidence scores.

The following must be implemented as real frontend interactions:

-   Navigation.
-   Facility switching.
-   Module switching.
-   Zone selection.
-   Event selection.
-   Date and month filtering.
-   Timeline interactions.
-   Charts and report filtering.
-   Event review workflows.
-   Export functionality.
-   Responsive behavior.

Clearly identify simulated data and simulated connections.

Do not imply that an actual camera, AI model, or backend service is
connected.

The frontend should use interfaces and service abstractions that make it
possible to replace mock data with real APIs later.

------------------------------------------------------------------------

# 15. Acceptance Criteria

The prototype is considered complete when:

## Application

-   [ ] The application runs locally.
-   [ ] Global navigation works.
-   [ ] The visual design is consistent.
-   [ ] The layout is responsive.
-   [ ] Mock data is centralized.

## Real-time Monitoring

-   [ ] Facility selector works.
-   [ ] Module selector works.
-   [ ] KPI cards update dynamically.
-   [ ] Facility zones are interactive.
-   [ ] Zone selection opens details.
-   [ ] Alerts are clickable.
-   [ ] Event details are accessible.
-   [ ] Live simulation updates the interface.

## Daily Timeline

-   [ ] Date selection works.
-   [ ] Facility selection works.
-   [ ] Module filtering works.
-   [ ] Timeline displays zones and time intervals.
-   [ ] Risk indicators are correctly represented.
-   [ ] Event blocks are clickable.
-   [ ] Event detail drawer works.
-   [ ] Daily summaries update consistently.

## Monthly Reports

-   [ ] Month selection works.
-   [ ] Facility selection works.
-   [ ] Module filtering works.
-   [ ] KPI cards update.
-   [ ] Charts display meaningful data.
-   [ ] High-risk zone ranking works.
-   [ ] Top detection categories are displayed.
-   [ ] Peak risk times are visualized.
-   [ ] Facility comparisons work.
-   [ ] Export functionality works.

## Event Management

-   [ ] Events can be searched and filtered.
-   [ ] Event statuses can be updated.
-   [ ] Event detail view works.
-   [ ] Evidence preview is available.
-   [ ] Review status is separate from severity.

## Architecture

-   [ ] Safety and Ergonomics are separate modules.
-   [ ] Shared event infrastructure supports both modules.
-   [ ] The data model supports continuous measurements.
-   [ ] Future intelligence modules can be added without redesigning the
    application shell.

------------------------------------------------------------------------

# 16. Implementation Instructions to the Coding Agent

Build the application as a coherent interactive product, not a
collection of disconnected dashboard mockups.

Recommended implementation sequence:

1.  Inspect the existing repository and identify its framework,
    dependencies, and conventions.
2.  Establish the application shell, sidebar, header, routing, and
    global design system.
3.  Define TypeScript types and centralized mock datasets.
4.  Implement Real-time Monitoring.
5.  Implement Daily Timeline.
6.  Implement Monthly Reports.
7.  Implement shared event details and investigation workflows.
8.  Implement filtering, state updates, and export functionality.
9.  Add simulated live behavior.
10. Verify all navigation and interactions.
11. Test responsive behavior.
12. Ensure that the application builds and runs without errors.

Prioritize a polished, coherent experience over unnecessary complexity.

Use realistic industrial sample data, meaningful chart values,
consistent risk classifications, and working interactions.

The most important deliverable is a frontend where a user can navigate
between facilities, monitor zones, inspect events, explore a day's
history, and analyze monthly performance without encountering dead
controls or inconsistent data.

**Build the complete interactive frontend prototype using the three
primary screens as the central product experience.**
