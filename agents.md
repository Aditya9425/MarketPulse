
# MarketPulse — AI Agent Instructions

## Project Overview

MarketPulse is a jewellery ERP website tracking and customer engagement platform.

The initial release focuses exclusively on tracking activity on one jewellery ERP website and converting that activity into actionable business insights.

The system includes:

- Customer and contact management
- Lead management
- Website activity tracking
- Buying-intent scoring
- Marketing campaign management
- Task management
- Notifications
- Analytics and reporting
- Authentication and role-based access control

The architecture must remain a modular monolith.

This is a single-organization implementation, not a multi-tenant SaaS platform.

## Source of Truth and Documentation Hierarchy

Before implementing any feature, consult the relevant project documentation.

Follow this hierarchy:

1. PRD — Defines product scope, requirements and expected behaviour.
2. Technical Design Document (TDD) — Defines architecture, technical decisions and implementation standards.
3. Supporting technical specifications — Define detailed database schemas, API contracts, security rules, tracking behaviour, scoring rules and testing requirements.
4. AGENTS.md — Defines how AI agents must work within the project.
5. Existing implementation — Must be respected unless an approved change requires modification.

Do not silently override documented requirements.

If two documents contradict each other:

- Stop the affected implementation.
- Identify the conflicting requirements.
- Explain the impact.
- Request clarification before proceeding.

Do not invent missing product requirements.

## Scope Control

### Initial Release

The initial release is limited to the original jewellery ERP website use case.

Implement only functionality approved for this release.

### Explicitly Out of Scope

Do not independently introduce:

- Multi-website tracking integrations.
- Multi-tenant SaaS architecture.
- AI-powered features.
- Unapproved external integrations.
- Unrequested microservices.
- Unnecessary infrastructure or architectural complexity.

Future-release ideas must not be implemented in the current release without explicit approval.

Do not expand the project scope simply because an implementation seems technically interesting.

## Frozen Technology Stack

Use the following approved technology stack.

### Frontend

- React
- Vite
- JavaScript ES Modules
- React Router
- Axios
- React Context
- Recharts
- Lucide icons

### Backend

- Node.js
- Express.js
- JavaScript ES Modules
- Mongoose
- MongoDB Atlas
- Socket.IO

### Security and Validation

- bcrypt
- JWT authentication
- HTTP-only cookies
- Zod
- Helmet
- CORS
- Rate limiting

### Logging and Testing

- Pino
- Vitest
- Supertest
- Playwright
- ESLint
- Prettier

### Project Management

- Monorepo
- npm workspaces
- Git and GitHub

Do not replace, upgrade or introduce major technologies without approval.

Before adding any dependency:

1. Check whether the functionality already exists in the project.
2. Check whether an existing dependency can handle it.
3. Evaluate security, maintenance and bundle/runtime impact.
4. Explain why the new dependency is necessary.
5. Request approval when it changes the approved stack or introduces a significant architectural dependency.

Do not install packages merely for convenience.

## Architecture Rules

### General Architecture

- Follow a modular monolith architecture.
- Maintain clear separation between frontend, backend and demo website.
- Keep business logic separate from HTTP request handling.
- Use reusable and maintainable components.
- Avoid unnecessary abstractions.
- Avoid duplicated business logic.
- Keep module responsibilities well-defined.

### Backend Layering

Follow this responsibility separation:

Routes → Middleware → Controllers → Services → Models

Responsibilities:

**Routes**
- Define API endpoints.
- Attach appropriate middleware.
- Map endpoints to controllers.

**Middleware**
- Authentication.
- Authorization.
- Request validation.
- Error handling.
- Rate limiting.
- Request logging.

**Controllers**
- Handle HTTP requests and responses.
- Extract validated input.
- Invoke service methods.
- Never contain substantial business logic.

**Services**
- Implement business rules.
- Coordinate database operations.
- Handle transactions or consistency requirements where applicable.
- Enforce business-level authorization where required.

**Models**
- Define Mongoose schemas.
- Define indexes.
- Define schema-level validation.
- Define appropriate model methods and relationships.

Do not put the entire application inside controllers.

### Frontend Architecture

- Use feature-based organization.
- Keep components focused and reusable.
- Keep API communication separate from UI components.
- Centralize API client configuration.
- Handle loading, empty, success and error states.
- Protect routes requiring authentication.
- Do not duplicate server-side business logic in the frontend.
- Avoid unnecessary global state.

### Demo Website

The demo website must remain separate from the dashboard application.

Its primary responsibility is to demonstrate the approved website tracking functionality.

Keep tracking scripts and event collection logic isolated and maintainable.

## Database Rules

- Use MongoDB Atlas with Mongoose.
- Follow the approved database design.
- Keep schema definitions centralized within their respective modules.
- Define indexes based on documented query patterns.
- Validate data at the application boundary.
- Enforce ownership and relationship constraints.
- Avoid unnecessary database queries.
- Use pagination for potentially large datasets.
- Avoid unbounded queries.
- Handle duplicate requests and event ingestion safely.

Never modify database schemas or remove fields without evaluating their impact on existing data, APIs and application behaviour.

For schema changes:

1. Inspect the existing schema.
2. Identify dependent services and queries.
3. Define a safe migration or data-transition strategy where necessary.
4. Implement the change.
5. Test existing and new behaviour.
6. Document the change.

Never delete production data as part of an ordinary development task.

## API Development Rules

- Use the approved versioned REST API structure.
- Follow the documented API contracts.
- Keep response formats consistent.
- Validate incoming requests using the approved validation approach.
- Use appropriate HTTP status codes.
- Handle errors through centralized error-handling middleware.
- Implement pagination, filtering and sorting according to API specifications.
- Apply authentication and authorization to protected endpoints.
- Do not expose internal stack traces or sensitive implementation details.

Do not independently rename, remove or change existing API fields.

If an API contract needs modification, identify all affected consumers before making the change.

## Authentication and Authorization

Security must be enforced by the backend.

- Never trust frontend-only authorization.
- Verify authentication before accessing protected resources.
- Enforce role-based access control.
- Enforce ownership checks.
- Follow the approved permission matrix.
- Hash passwords using bcrypt.
- Never store plaintext passwords.
- Follow the approved JWT and refresh-token lifecycle.
- Use HTTP-only cookies where specified.
- Protect against brute-force attempts.
- Never expose secrets or authentication tokens in logs.
- Never commit credentials or environment files.

Do not weaken security controls to make development or testing easier.

## Website Tracking Rules

Website tracking is a core MarketPulse capability.

- Follow the approved event tracking specification.
- Use the documented event names and payload structure.
- Validate incoming tracking events.
- Associate events with the correct visitor and session identifiers.
- Handle duplicate event submissions safely.
- Respect the documented tracking and attribution rules.
- Avoid collecting unnecessary personal information.
- Prevent untrusted tracking payloads from modifying protected business data.

Do not invent new event types or change scoring behaviour without approval.

## Buying-Intent Scoring

The scoring engine must follow the approved scoring specification.

- Keep scoring logic separate from controllers.
- Use centralized and maintainable scoring rules.
- Prevent duplicate scoring.
- Respect documented score limits.
- Ensure repeated visits follow the approved policy.
- Make scoring calculations testable.
- Record sufficient information to investigate unexpected score changes.

Do not independently modify scoring weights, thresholds, bonuses or normalization rules.

If the scoring specification contains unresolved decisions, stop and request clarification rather than treating a proposal as approved behaviour.

## Real-Time Notifications

- Use Socket.IO only for documented real-time functionality.
- Authenticate socket connections.
- Authorize access to notification channels.
- Prevent users from subscribing to unauthorized rooms.
- Handle disconnects and reconnections safely.
- Avoid sending sensitive information through unauthorized events.

## Security Standards

Security is a release requirement, not an optional improvement.

Always:

- Validate untrusted input.
- Sanitize data where appropriate.
- Apply authentication and authorization.
- Protect against injection attacks.
- Configure CORS explicitly.
- Use secure cookie settings.
- Apply appropriate rate limits.
- Use secure environment-variable handling.
- Avoid leaking sensitive information.
- Follow secure error-handling practices.
- Review file uploads and external input boundaries.
- Keep dependencies reasonably current and check for known vulnerabilities.

Never:

- Hardcode credentials.
- Commit `.env` files.
- Disable authentication to bypass a problem.
- Disable validation to make tests pass.
- Expose secrets in frontend code.
- Trust client-provided role or ownership information.
- Ignore security warnings without investigation.

## Validation and Error Handling

- Validate request bodies, query parameters and route parameters.
- Use consistent validation schemas.
- Return structured and predictable errors.
- Do not silently swallow exceptions.
- Log unexpected failures with appropriate context.
- Avoid exposing internal implementation details to users.
- Distinguish expected business errors from unexpected server failures.

## Testing Requirements

Testing is mandatory throughout development.

### Required Test Categories

1. Unit tests
2. Integration tests
3. API tests
4. Frontend tests
5. End-to-end tests using Playwright
6. Manual responsive and browser checks

Playwright E2E testing is mandatory for release. It is not optional.

### Testing Rules

- Write tests for new business logic.
- Test success and failure scenarios.
- Test authorization and ownership boundaries.
- Test invalid and malicious inputs.
- Test duplicate requests and idempotency.
- Test important database constraints and indexes.
- Test API contract compliance.
- Avoid tests that merely reproduce implementation details.
- Never remove or weaken a test simply to make the test suite pass.

When fixing a bug:

1. Reproduce the issue.
2. Add a regression test where appropriate.
3. Fix the underlying cause.
4. Run relevant tests.
5. Run affected broader test suites.

Never claim a test passed unless it was actually executed successfully.

## Logging and Monitoring

- Use the approved Pino logging setup.
- Keep logs structured.
- Include useful request and error context.
- Avoid logging passwords, tokens, secrets or unnecessary personal information.
- Use appropriate log levels.
- Ensure errors are diagnosable without exposing sensitive information.

## Performance and Reliability

- Avoid unnecessary database calls.
- Use appropriate indexes.
- Avoid N+1 query patterns.
- Paginate large datasets.
- Avoid unnecessary frontend re-renders.
- Avoid oversized frontend bundles.
- Handle asynchronous operations safely.
- Consider failure and retry behaviour for external or real-time operations.
- Keep the application responsive under expected usage.

Do not introduce premature optimization without evidence.

## Code Quality Standards

- Use JavaScript ES Modules consistently.
- Follow existing naming conventions.
- Prefer descriptive variable and function names.
- Keep functions focused.
- Avoid unnecessarily complex conditional logic.
- Avoid duplicated code.
- Avoid unexplained magic numbers.
- Use centralized constants for shared business rules.
- Add comments when they explain reasoning, constraints or non-obvious behaviour.
- Do not add comments that merely restate the code.
- Keep formatting and linting consistent.

Do not introduce TypeScript, a new framework or a different coding paradigm without approval.

## Git and Change Management

- Work on the appropriate feature branch when required by the workflow.
- Keep changes focused on the assigned task.
- Do not overwrite unrelated work.
- Do not modify unrelated files.
- Do not rewrite Git history or force-push without explicit authorization.
- Do not commit secrets, build artifacts or temporary files.
- Use meaningful commit messages.
- Review the final diff before reporting completion.

Never run destructive Git commands without explicit approval.

## Documentation Rules

Update relevant documentation whenever an implementation changes:

- API behaviour.
- Database structure.
- Environment configuration.
- Security behaviour.
- Business logic.
- Architecture.
- Deployment configuration.

Do not allow documentation to become inconsistent with the implementation.

Do not create duplicate documentation when an existing document can be updated.

## AI Agent Workflow

Every agent must follow this workflow.

### Before Starting

1. Read the root AGENTS.md.
2. Read relevant scoped AGENTS.md files, if present.
3. Understand the assigned task and acceptance criteria.
4. Inspect the existing repository structure.
5. Read relevant PRD, TDD and technical specifications.
6. Inspect existing implementations before proposing changes.
7. Identify dependencies and affected modules.
8. Identify security and data-integrity implications.

### During Implementation

1. Work only within the assigned scope.
2. Make incremental changes.
3. Follow existing architecture and conventions.
4. Reuse existing components and utilities where appropriate.
5. Avoid unnecessary dependencies.
6. Preserve existing functionality.
7. Add or update tests.
8. Update relevant documentation.

### After Implementation

1. Review the complete diff.
2. Check for unintended modifications.
3. Run relevant tests.
4. Run linting and formatting checks where configured.
5. Verify the requested acceptance criteria.
6. Report any unresolved issues.
7. Summarize the implementation.

Never mark a task complete based only on code generation.

## Mandatory Stop Conditions

An agent must stop and request approval before proceeding if:

- A task requires changing the approved technology stack.
- A task changes the product scope.
- A task introduces a new architectural pattern.
- A task modifies an approved database contract.
- A task changes authentication or authorization policy.
- A task changes scoring rules.
- A task changes the API contract.
- A task requires destructive database operations.
- Documentation contains conflicting requirements.
- A critical security concern is discovered.
- Required information is missing and cannot safely be inferred.

Agents may recommend improvements, but recommendations are not authorization to implement them.

## Definition of Done

A task is complete only when:

- The requested functionality is implemented.
- Existing functionality remains intact.
- Acceptance criteria are satisfied.
- Relevant tests are written or updated.
- Relevant tests pass.
- Security implications are addressed.
- Error and edge cases are handled.
- Documentation is updated where necessary.
- The final changes have been reviewed.
- Known limitations are reported.

## Release Requirements

A production release must not proceed unless all approved release gates are satisfied.

Required release gates:

- All mandatory test suites pass.
- Playwright E2E tests pass.
- Manual responsive and browser checks are completed.
- No unresolved critical security issues remain.
- RBAC and ownership checks are verified.
- Scoring and idempotency are verified.
- Database constraints and indexes are verified.
- API contract compliance is verified.
- Production smoke tests pass.
- Backup restoration has been demonstrated.

Do not bypass release gates without explicit authorization.

## Agent Completion Report

After every assigned task, provide:

**Task:** What was requested.

**Implementation:** What was changed.

**Files Modified:** List of changed files.

**Tests Executed:** Exact tests and their results.

**Validation:** Acceptance criteria verified.

**Security Considerations:** Relevant security checks performed.

**Outstanding Issues:** Known limitations or unresolved decisions.

**Next Step:** The logical next implementation task.

Be precise. Do not claim work that was not performed.

---

## Final Principle

MarketPulse must be built as a maintainable, secure and production-oriented application.

Prefer correctness over speed, clarity over cleverness, and controlled engineering decisions over uncontrolled AI-generated changes.

AI agents are implementation assistants. They do not own product decisions, architecture approval or release authorization.
