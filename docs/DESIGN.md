# MarketPulse — Frontend Design System & Architecture

**Document:** `docs/design.md`  
**Product:** MarketPulse  
**Version:** 1.0  
**Scope:** MarketPulse V1  
**Status:** Design direction approved; implementation specification  
**Authority:** Single source of truth for frontend design and UI/UX decisions.

---

# 1. Purpose and Design Philosophy

This document defines the complete visual identity, frontend architecture, design system, component standards, interaction patterns and user experience requirements for MarketPulse V1.

Every frontend implementation must follow this document.

The objective is to create a premium, modern, professional B2B SaaS application that feels polished, consistent, intuitive and production-ready.

MarketPulse must not look like:

- A generic admin dashboard template.
- A collection of unrelated pages.
- A basic college project.
- An interface overloaded with colourful gradients.
- A collection of components with inconsistent spacing and behaviour.

## 1.1 Core Design Principles

1. Minimalism: Keep the interface clean and purposeful.
2. Clarity: Every element must communicate its purpose.
3. Consistency: Shared components must look and behave consistently.
4. Accessibility: Every user must be able to interact with the application effectively.
5. Responsiveness: Support desktop, tablet and mobile.
6. Performance: Animations and interactions must not compromise performance.
7. Scalability: New modules must follow the established design system.
8. Data readability: Prioritize information hierarchy over decoration.

## 1.2 Visual Inspiration

The design direction takes inspiration from:

- Apple: Minimalism, typography, spacing and polished interactions.
- shadcn/ui: Clean component styling, neutral surfaces and design consistency.
- Linear: Professional SaaS workflows and subtle interactions.
- Stripe: Structured dashboards, data presentation and visual hierarchy.

These are design references, not templates to copy.

---

# 2. Product Design Identity

## 2.1 Theme System

MarketPulse must support three appearance preferences:

- System
- Light
- Dark

Default appearance: System.

The application must detect the operating system's preferred color scheme.

Users must be able to override the system preference.

The selected preference must persist across sessions.

Theme changes must update all components consistently without requiring a page reload.

Use CSS variables as the source of truth for theme tokens.

## 2.2 Colour Philosophy

MarketPulse follows a monochromatic design philosophy.

Black, white and neutral grey are the primary visual foundation.

Colour should communicate meaning rather than decorate the interface.

### Primary neutral palette

Illustrative starting values:

| Token             | Light theme      | Dark theme       |
| ----------------- | ---------------- | ---------------- |
| Background        | #FAFAFA          | #09090B          |
| Foreground        | #09090B          | #FAFAFA          |
| Card              | #FFFFFF          | #18181B          |
| Secondary surface | #F4F4F5          | #27272A          |
| Muted surface     | #F4F4F5          | #27272A          |
| Muted text        | #71717A          | #A1A1AA          |
| Border            | #E4E4E7          | #3F3F46          |
| Input             | #E4E4E7          | #3F3F46          |
| Sidebar           | #FFFFFF          | #111113          |
| Overlay           | rgba(0,0,0,0.45) | rgba(0,0,0,0.65) |

These values are initial design tokens. Validate contrast and adjust them during implementation.

### Semantic colours

Use semantic colours only when necessary.

| Purpose             | Colour family |
| ------------------- | ------------- |
| Success             | Green         |
| Error / Destructive | Red           |
| Information         | Blue          |
| Warning             | Amber         |
| Neutral status      | Grey          |

Examples:

- Successful payment or operation: Green.
- Failed operation: Red.
- Informational notification: Blue.
- Pending action: Amber.
- Inactive record: Grey.

Semantic colours must work in both themes.

Avoid using semantic colours as decorative accents.

## 2.3 Colour Usage Rules

- Do not assign a different accent colour to every module.
- Do not use gradients as a default background treatment.
- Do not use colourful cards unnecessarily.
- Do not use bright colours for ordinary buttons.
- Prefer neutral surfaces with clear borders and typography.
- Use colour only when it improves comprehension.

---

# 3. Glassmorphism and Surface Design

Glassmorphism is an important part of MarketPulse's visual identity.

However, it must be restrained and functional.

## 3.1 Approved Usage

Glass effects may be used for:

- Sidebar surfaces.
- Floating navigation.
- Modal backdrops.
- Dropdown menus.
- Popovers.
- Floating action elements.
- Selected overlay panels.
- Contextual toolbars.

## 3.2 Avoid Glass Effects For

- Large data tables.
- Dense forms.
- Important business information.
- Complex analytics visualizations.
- Primary content surfaces requiring high readability.

## 3.3 Glass Design Rules

- Use subtle transparency.
- Use backdrop blur carefully.
- Maintain visible borders.
- Maintain readable foreground contrast.
- Avoid excessive blur.
- Avoid layering multiple translucent surfaces unnecessarily.

Glassmorphism must enhance the interface, not reduce usability.

## 3.4 Surface Hierarchy

Use three primary surface levels:

1. Application background.
2. Content surfaces and cards.
3. Floating and overlay surfaces.

Maintain consistent border radii, borders and elevation.

Avoid excessive shadows.

---

# 4. Typography System

Typography must be clean, readable and professional.

Recommended font:

**Inter**

Use a consistent typography hierarchy.

| Element           | Recommended size |
| ----------------- | ---------------- |
| Main page heading | 24–30px          |
| Section heading   | 18–20px          |
| Card heading      | 14–16px          |
| Body text         | 14px             |
| Secondary text    | 12–13px          |
| Table text        | 13–14px          |
| Form labels       | 13–14px          |
| Small metadata    | 11–12px          |

Use font weights consistently:

- 400: Regular body text.
- 500: Labels and secondary emphasis.
- 600: Section headings and important values.
- 700: Major headings when appropriate.

Avoid unnecessarily bold text.

Numbers, financial values, percentages and analytics metrics must remain easy to scan.

---

# 5. Spacing and Layout System

Use a consistent spacing scale based on multiples of four.

| Token | Value |
| ----- | ----- |
| xs    | 4px   |
| sm    | 8px   |
| md    | 12px  |
| lg    | 16px  |
| xl    | 20px  |
| 2xl   | 24px  |
| 3xl   | 32px  |
| 4xl   | 40px  |
| 5xl   | 48px  |

Avoid arbitrary spacing values unless required by a specific component.

## 5.1 Border Radius

Recommended values:

- Small controls: 6px.
- Inputs and buttons: 8px.
- Cards: 12px.
- Dialogs: 16px.
- Large containers: 20px.

Maintain consistency.

## 5.2 Application Layout

The application should use a persistent sidebar and a flexible content workspace.

Desktop layout:

- Sidebar on the left.
- Main content area.
- Optional contextual panel when necessary.
- Top header containing page context and user actions.

Avoid unnecessarily complex navigation.

### Sidebar

The sidebar should contain:

- MarketPulse identity.
- Primary navigation.
- Grouped navigation sections.
- Current selected page indicator.
- User profile and settings access.
- Collapse/expand functionality.

The sidebar should support compact and expanded states.

### Header

The header may contain:

- Breadcrumbs.
- Current page title where appropriate.
- Search access.
- Notifications.
- Theme selector.
- User profile menu.

Do not overcrowd the header.

### Main Content

Each page should contain:

1. Page heading.
2. Relevant primary action.
3. Optional supporting description.
4. Main page content.
5. Contextual secondary actions.

Maintain a consistent content width and spacing hierarchy.

---

# 6. Complete Application Sitemap

MarketPulse V1 contains eight functional modules.

The frontend must support all eight modules without expanding the frozen V1 product scope.

## 6.1 Authentication

Routes:

- `/login`
- `/accept-invitation`

Screens:

- Login.
- Invitation acceptance.
- Authentication loading.
- Session expired.
- Unauthorized access.
- Account inactive.

No public registration page.

## 6.2 Dashboard

Route:

- `/dashboard`

Purpose:

Provide a summarized view of sales and marketing intelligence.

Potential dashboard sections:

- Overview metrics.
- Company statistics.
- Lead statistics.
- Conversion information.
- Buying-intent overview.
- Recent website activity.
- Recent leads.
- Pending tasks.
- Recent notifications.

Dashboard information must respect the authenticated user's permissions.

Do not display fabricated metrics in production.

## 6.3 Company Management

Routes:

- `/companies`
- `/companies/:companyId`

Screens:

- Company listing.
- Company details.
- Create company.
- Edit company.
- Company activity.
- Associated contacts.
- Associated leads.
- Buying-intent summary.

Company listing should support:

- Search.
- Filters.
- Sorting.
- Pagination.
- Assignment information.
- Account status.
- Intent score.

The company details page should organize information into logical sections or tabs.

## 6.4 Contact Management

Routes:

- `/contacts`
- `/contacts/:contactId`

Screens:

- Contact listing.
- Contact details.
- Create contact.
- Edit contact.

Contact details should show:

- Personal information.
- Associated company.
- Relevant interactions.
- Related leads.
- Campaign associations where authorized.

## 6.5 Lead Management

Routes:

- `/leads`
- `/leads/:leadId`

Screens:

- Lead listing.
- Lead details.
- Create lead.
- Edit lead.
- Lead assignment.
- Lead status updates.

Lead listing should support:

- Search.
- Status filters.
- Assignment filters.
- Company filters.
- Sorting.
- Pagination.

Lead details should communicate:

- Lead status.
- Associated company.
- Contact information.
- Assigned representative.
- Activity history.
- Related tasks.

## 6.6 Website Activity and Visitor Tracking

Routes:

- `/activity`
- `/activity/:activityId`

Screens:

- Activity overview.
- Activity listing.
- Activity details.
- Visitor activity history.
- Company-related activity.

Focus on presenting meaningful website activity clearly.

Use timelines and structured event information where appropriate.

V1 supports exactly one designated jewellery ERP demonstration website.

Do not introduce multi-website onboarding or general-purpose tracking configuration.

## 6.7 Buying Intent Scoring

Routes:

- `/intent`
- `/intent/:companyId`

Screens:

- Intent overview.
- Intent score distribution.
- High-intent companies.
- Intent classifications.
- Score breakdown.

Visualizations should explain why a company received its score.

Use consistent score representations.

Do not use arbitrary decorative gauges.

## 6.8 Campaign Management

Routes:

- `/campaigns`
- `/campaigns/:campaignId`

Screens:

- Campaign listing.
- Campaign creation.
- Campaign editing.
- Campaign details.
- Audience management.
- Campaign performance.

Campaign pages should clearly communicate:

- Campaign name.
- Status.
- Audience size.
- Relevant dates.
- Performance information.

## 6.9 Analytics Dashboard

Routes:

- `/analytics`
- `/analytics/sales`
- `/analytics/marketing`

Screens:

- Analytics overview.
- Sales analytics.
- Marketing analytics.
- Conversion reports.
- Performance summaries.

Charts must have:

- Clear titles.
- Readable axes.
- Useful tooltips.
- Proper legends.
- Responsive sizing.
- Empty and loading states.

Never rely on colour alone to distinguish chart series.

## 6.10 Tasks and Notifications

Routes:

- `/tasks`
- `/notifications`

Tasks screens:

- Task listing.
- Create task.
- Edit task.
- Task details.
- Calendar representation where useful.

Notifications screens:

- Notification center.
- Read/unread states.
- Notification details.

---

# 7. Role-Based User Experience

MarketPulse supports four frozen roles.

- admin
- sales_manager
- sales_representative
- marketing_manager

The frontend must adapt navigation and visible actions according to backend-provided permissions.

## 7.1 Admin

Navigation:

- Dashboard.
- Companies.
- Contacts.
- Leads.
- Website Activity.
- Intent Scoring.
- Campaigns.
- Analytics.
- Tasks.
- Notifications.
- User Management.
- Settings.

Admin has application-wide access according to the frozen permission matrix.

## 7.2 Sales Manager

Navigation:

- Dashboard.
- Companies.
- Contacts.
- Leads.
- Website Activity.
- Intent Scoring.
- Sales Analytics.
- Tasks.
- Notifications.
- Settings.

The manager must only see data permitted by Team scope.

## 7.3 Sales Representative

Navigation:

- Dashboard.
- Assigned Companies.
- Contacts.
- Assigned Leads.
- Relevant Website Activity.
- Intent information where permitted.
- My Tasks.
- Notifications.
- Settings.

The representative must only access assigned records and permitted related data.

## 7.4 Marketing Manager

Navigation:

- Dashboard.
- Campaigns.
- Campaign Audiences.
- Campaign Analytics.
- Notifications.
- Settings.

Company and contact information may only be exposed within authorized campaign scope.

No unrestricted sales-lead access.

## 7.5 Important Authorization Rule

Frontend visibility is not security.

The backend remains the source of truth.

Frontend components may hide unavailable actions for usability, but all API operations must independently validate authorization and record ownership.

Never derive permissions solely from hardcoded role checks.

Prefer permission-aware helpers such as:

- `canViewCompanies`
- `canCreateLead`
- `canAssignLead`
- `canManageCampaigns`
- `canManageUsers`

The actual permission definitions must remain consistent with the frozen RBAC matrix.

---

# 8. Frontend Technology Stack

The following stack is the proposed standard for MarketPulse V1.

Existing working dependencies must be inspected before installation or replacement.

| Category      | Technology                   | Responsibility                        |
| ------------- | ---------------------------- | ------------------------------------- |
| UI framework  | React 19                     | Component-based interface             |
| Build tool    | Vite 6                       | Development and production builds     |
| Language      | Existing project language    | Maintain repository consistency       |
| Styling       | CSS variables + Tailwind CSS | Design tokens and styling             |
| Components    | shadcn/ui                    | Reusable interface components         |
| Primitives    | Radix UI                     | Accessible component behaviour        |
| Icons         | Lucide React                 | Consistent iconography                |
| Animation     | Motion                       | Premium interactions                  |
| Routing       | React Router                 | Application navigation                |
| API client    | Axios                        | Backend communication                 |
| Server state  | TanStack Query               | Fetching, caching and mutations       |
| Client state  | React Context                | Authentication and global preferences |
| Forms         | React Hook Form              | Form state                            |
| Validation    | Zod                          | Schema validation                     |
| Tables        | TanStack Table               | Data tables                           |
| Charts        | Recharts                     | Analytics visualizations              |
| Notifications | Sonner                       | Toast notifications                   |

## 8.1 Dependency Rules

- Do not add unnecessary dependencies.
- Do not introduce duplicate libraries for the same purpose.
- Do not upgrade existing dependencies without justification.
- Keep library versions compatible with the existing project.
- Prefer maintained libraries.
- Document important dependency decisions.

Redux is not required by default.

React Context and TanStack Query should cover the current application requirements.

---

# 9. Component Architecture

Use a reusable component architecture.

Components should be organized by responsibility.

Suggested structure:

client/src/
app/
router.jsx
providers/
layouts/

components/
ui/
common/
navigation/
feedback/
data-display/

modules/
auth/
components/
pages/
hooks/
services/

    dashboard/
      components/
      pages/
      hooks/
      services/

    companies/
      components/
      pages/
      hooks/
      services/

    contacts/
      components/
      pages/
      hooks/
      services/

    leads/
      components/
      pages/
      hooks/
      services/

    activity/
      components/
      pages/
      hooks/
      services/

    intent/
      components/
      pages/
      hooks/
      services/

    campaigns/
      components/
      pages/
      hooks/
      services/

    analytics/
      components/
      pages/
      hooks/
      services/

    tasks/
      components/
      pages/
      hooks/
      services/

    notifications/
      components/
      pages/
      hooks/
      services/

    users/
      components/
      pages/
      hooks/
      services/

context/
hooks/
lib/
services/
styles/

This is a logical reference structure.

Adapt it to existing repository conventions rather than creating duplicate structures.

## 9.1 Component Responsibilities

### UI Components

Generic reusable elements:

- Button.
- Input.
- Select.
- Checkbox.
- Radio group.
- Dialog.
- Dropdown.
- Tooltip.
- Badge.
- Avatar.
- Skeleton.
- Tabs.
- Card.
- Table primitives.

### Common Components

Application-level reusable elements:

- PageHeader.
- SearchBar.
- FilterBar.
- StatusBadge.
- EmptyState.
- ErrorState.
- LoadingState.
- ConfirmDialog.
- DataTable.
- Pagination.
- Breadcrumbs.

### Layout Components

- AppLayout.
- AuthLayout.
- DashboardLayout.
- Sidebar.
- Header.
- MobileNavigation.

Avoid duplicating the same component across modules.

---

# 10. Design Component Standards

## 10.1 Buttons

Support:

- Primary.
- Secondary.
- Outline.
- Ghost.
- Destructive.
- Link.

Buttons must have:

- Default state.
- Hover state.
- Active state.
- Focus state.
- Disabled state.
- Loading state where applicable.

Do not use multiple competing primary buttons in the same section.

## 10.2 Forms

Forms must include:

- Visible labels.
- Clear input purpose.
- Inline validation.
- Error messages.
- Required field indication.
- Disabled states.
- Submission loading states.

Use React Hook Form and Zod where appropriate.

Do not rely on placeholder text as the only label.

## 10.3 Tables

Tables must support the functionality required by their respective modules.

Potential capabilities:

- Sorting.
- Filtering.
- Pagination.
- Search.
- Row selection.
- Action menus.
- Loading skeletons.
- Empty states.

Use TanStack Table.

Use server-side pagination and filtering when supported by backend APIs.

Avoid unnecessarily dense tables.

## 10.4 Cards

Cards should organize related information.

Use consistent:

- Padding.
- Border radius.
- Border.
- Surface.
- Typography.

Avoid excessive nested cards.

## 10.5 Dialogs and Modals

Use dialogs for focused interactions.

Examples:

- Confirm deletion.
- Create record.
- Edit record.
- Assign lead.
- Invite user.

Dialogs must support keyboard interaction and focus management.

Use full-page forms when the workflow is complex.

## 10.6 Status Badges

Use semantic colours consistently.

Examples:

- Active: Green.
- Pending: Amber.
- Failed: Red.
- Information: Blue.
- Inactive: Grey.

Do not use badges as decorative labels.

---

# 11. Animation and Interaction System

MarketPulse should feel responsive and premium.

Motion must be purposeful.

Use Motion for complex animations and CSS transitions for simple interactions.

## 11.1 Approved Animations

- Page transitions.
- Modal entrance and exit.
- Dropdown reveal.
- Sidebar expansion.
- Button feedback.
- Hover feedback.
- Toast entrance and exit.
- Chart transitions.
- Subtle loading animations.

## 11.2 Animation Principles

- Keep transitions short.
- Prefer opacity and transform.
- Avoid excessive movement.
- Avoid animations that delay user actions.
- Avoid unnecessary animation on every component.
- Maintain consistency across modules.

Suggested timing:

| Interaction       | Duration  |
| ----------------- | --------- |
| Button feedback   | 100–150ms |
| Hover transitions | 120–180ms |
| Dropdown          | 150–200ms |
| Dialog            | 180–240ms |
| Page transitions  | 150–250ms |

These are starting guidelines, not rigid requirements.

## 11.3 Accessibility

Respect `prefers-reduced-motion`.

Provide a reduced-motion experience.

Every interactive element must have visible focus feedback.

---

# 12. Responsive Design

MarketPulse is primarily a desktop productivity application.

However, all important workflows must remain usable on smaller devices.

## 12.1 Desktop

- Persistent sidebar.
- Full data tables.
- Multi-column layouts.
- Detailed analytics.
- Contextual panels where useful.

## 12.2 Tablet

- Collapsible sidebar.
- Reduced column count.
- Responsive card layouts.
- Horizontally scrollable tables only when necessary.

## 12.3 Mobile

- Compact navigation.
- Simplified page layouts.
- Stacked cards.
- Touch-friendly controls.
- Responsive forms.
- Important actions easily accessible.

Do not simply shrink the desktop interface.

Adapt the information hierarchy for smaller screens.

Suggested responsive breakpoints:

- Mobile: below 640px.
- Tablet: 640px–1023px.
- Desktop: 1024px and above.

Use consistent breakpoint tokens.

---

# 13. Data Visualization

Analytics and intent scoring are important parts of MarketPulse.

Charts must prioritize comprehension.

Use Recharts.

Possible visualizations:

- Line charts for activity trends.
- Bar charts for comparisons.
- Pie/donut charts only when category proportions matter.
- Funnel charts where conversion stages are available.
- Score distributions for buying intent.
- Timeline representations for activity history.

Rules:

1. Avoid unnecessary 3D charts.
2. Avoid excessive gridlines.
3. Use clear labels.
4. Provide useful tooltips.
5. Support responsive dimensions.
6. Never use colour as the only information carrier.
7. Provide accessible textual summaries where appropriate.
8. Handle missing and empty datasets gracefully.

Never fabricate analytics data in production.

---

# 14. Frontend State Management

Use different state mechanisms for different responsibilities.

## 14.1 React Context

Use for:

- Authentication state.
- Current user.
- Global theme preference.
- Global application preferences where needed.

Avoid turning Context into a general-purpose server data store.

## 14.2 TanStack Query

Use for:

- Companies.
- Contacts.
- Leads.
- Campaigns.
- Analytics.
- Tasks.
- Notifications.
- User management.

Benefits:

- Caching.
- Request deduplication.
- Loading states.
- Error handling.
- Mutations.
- Query invalidation.

## 14.3 Local Component State

Use React state for temporary UI concerns:

- Dialog visibility.
- Selected tabs.
- Local filters.
- Dropdown state.
- Temporary selections.

Keep state as close as possible to the components that need it.

---

# 15. API and Authentication Integration

The frontend must use the existing centralized Axios instance.

Do not create independent Axios instances inside modules.

Requirements:

- Centralized API base URL.
- Consistent error normalization.
- Credentials included where required.
- Proper CSRF token handling.
- Authentication session restoration.
- Automatic access-token refresh.
- Proper logout handling.
- Safe handling of expired sessions.

Authentication tokens must never be stored in localStorage or sessionStorage.

Use the approved HTTP-only cookie architecture.

Do not implement authorization exclusively in frontend code.

## 15.1 API Response Handling

Every data-driven page must handle:

1. Loading.
2. Success.
3. Empty data.
4. API failure.
5. Unauthorized response.
6. Network failure.

Do not show a blank screen when an API request fails.

---

# 16. User Experience States

Every major page must define the following states.

## Loading State

Use skeletons that resemble the final content structure.

Avoid full-page spinners when partial content can load independently.

## Empty State

Explain:

- What is missing.
- Why the page may be empty.
- What action the user can take.

Example:

"No companies found. Try adjusting your filters."

## Error State

Show a useful message.

Provide retry functionality when appropriate.

Never expose internal server errors or stack traces to users.

## Success State

Use restrained confirmation feedback.

Use Sonner for appropriate toast notifications.

## Disabled State

Explain why an action is unavailable where useful.

---

# 17. Accessibility Standards

Accessibility is mandatory.

Requirements:

- Semantic HTML.
- Keyboard navigation.
- Visible focus indicators.
- Proper form labels.
- Accessible dialogs.
- Correct heading hierarchy.
- Sufficient contrast.
- Accessible charts.
- Alternative text for meaningful images.
- Screen-reader-friendly status messages.
- Reduced-motion support.

Target WCAG 2.2 AA where applicable.

Do not sacrifice accessibility for visual appearance.

---

# 18. Performance Standards

The application must remain responsive.

Requirements:

- Lazy-load major route modules where beneficial.
- Avoid unnecessary component re-renders.
- Use efficient query caching.
- Avoid excessive animations.
- Optimize large data tables.
- Avoid loading unnecessary chart libraries on unrelated pages.
- Optimize images and assets.
- Avoid unnecessary dependencies.

Use loading skeletons for longer data-fetching operations.

---

# 19. Frontend Testing

UI implementation must include tests.

Recommended tools:

- Vitest.
- React Testing Library.
- Playwright.

Test:

- Theme switching.
- Navigation.
- Responsive layouts.
- Authentication flows.
- Role-aware navigation.
- Forms and validation.
- Tables and filtering.
- Loading states.
- Empty states.
- Error states.
- Dialog interactions.
- Keyboard accessibility.

Visual changes must not break existing frontend tests.

---

# 20. Design Consistency Rules

These rules apply across every MarketPulse screen.

1. Reuse established components.
2. Use design tokens instead of arbitrary colours.
3. Follow the spacing system.
4. Maintain typography consistency.
5. Maintain consistent border radii.
6. Use semantic colours appropriately.
7. Keep glass effects restrained.
8. Use animations purposefully.
9. Maintain responsive behaviour.
10. Follow accessibility requirements.

Do not introduce a new visual style for an individual module.

New components must follow existing conventions.

If a new reusable pattern is introduced, document it.

---

# 21. Frontend Implementation Workflow

Follow this workflow whenever implementing a new UI feature.

### Step 1 — Understand

Read this document and inspect the existing frontend architecture.

Understand the feature and its user journey.

### Step 2 — Plan

Identify:

- Screens affected.
- Components required.
- Existing components to reuse.
- API dependencies.
- Permissions involved.
- Responsive considerations.

### Step 3 — Design

Establish the screen layout and interaction behaviour.

For major screens, prepare a high-fidelity preview before implementation.

### Step 4 — Implement

Build reusable components first.

Implement the screen using the established design system.

### Step 5 — Integrate

Connect the screen to actual backend APIs.

Implement loading, error, empty and success states.

### Step 6 — Verify

Test:

- Light theme.
- Dark theme.
- Responsive layouts.
- Interactions.
- Permissions.
- Accessibility.
- Existing functionality.

### Step 7 — Document

Update this document if an approved design-system or architecture decision changes.

---

# 22. Mandatory AI Agent Instructions

Any AI coding agent working on MarketPulse frontend or UI/UX tasks must follow these instructions.

Before making frontend changes:

1. Read `docs/design.md` completely.
2. Read `AGENTS.md`.
3. Inspect existing frontend implementation.
4. Reuse established design tokens and components.
5. Respect frozen product scope and RBAC decisions.
6. Avoid unnecessary dependencies.
7. Avoid creating duplicate components.
8. Do not invent new visual styles.
9. Follow the approved responsive and accessibility standards.
10. Run relevant frontend tests after implementation.

If a requirement conflicts with this document:

- Identify the conflict.
- Explain the reason.
- Propose a solution.
- Wait for approval before changing an established design decision.

Do not silently override this specification.

## Mandatory instruction for future prompts

Whenever a new frontend task is started, the prompt must explicitly include:

"Read and strictly follow `docs/design.md` before making any frontend, UI or UX changes. It is the authoritative source of truth for MarketPulse's visual identity, design system and frontend architecture."

---

# 23. Scope Protection

This document governs the frontend design of MarketPulse V1.

Do not introduce features outside the frozen V1 product scope.

V1 supports exactly one designated jewellery ERP demonstration website.

Do not implement multi-website onboarding, multi-tenant SaaS functionality or other deferred future-version capabilities as part of frontend design.

Design architecture should remain extensible without prematurely implementing future features.

---

# 24. Definition of Done — Frontend Feature

A frontend feature is complete only when:

- It follows the approved design system.
- It works in light and dark themes.
- It is responsive.
- It has loading, error and empty states where applicable.
- It follows accessibility requirements.
- It uses reusable components.
- It integrates with the correct APIs.
- It respects backend-enforced permissions.
- It passes relevant tests.
- It introduces no unintended regressions.
- Documentation is updated when required.

---

# Final Design Principle

MarketPulse should feel like one cohesive, premium product.

Every page, interaction, component and workflow must communicate the same design philosophy:

**Minimal. Intelligent. Precise. Professional.**

The interface should never compete with the information it presents.

The product's value must be visible through clarity, consistency, performance and thoughtful interactions.

**This document is the authoritative frontend design reference for MarketPulse V1.**
