# DevOps Examination Report

> Complete this report from your own run. Replace every bracketed field, insert genuine terminal output and screenshots, and remove evidence you did not personally collect. The application contains synthetic fleet records; those are not deployment evidence. Export the completed report to `RegistrationNumber_CAT1.pdf` and verify the PDF and repository URL before submission.

## Student information

- Name: [Your name]
- Registration number: [Your registration number]
- Examination title: [Examination title]
- Submission date: [Date]
- Git repository URL: [Public/reviewer-accessible repository URL]

## Executive summary

[In first person, summarize the real problem, solution, deployment target, validation performed, and outcome.]

## Scenario description

[Describe the organisation, operating constraints, users, business problem, and why this fleet operations solution is relevant. Distinguish assumptions from measured facts.]

## Project planning and design

### Requirements

[Functional, non-functional, security, availability, and time-box requirements.]

### Proposed solution and architecture

```text
Operator browser
      | HTTP :8080
      v
React dashboard / unprivileged Nginx
      | /api proxy over private service network
      v
Node.js / Express service :8000  ---- health/readiness endpoints
      |
      v
PostgreSQL :5432 with persistent storage
```

### Network plan

[Record the actual host name, interface, assigned address/prefix, default route, DNS, exposed host ports, internal service ports, and test results. Do not copy example output.]

### Technology selection and justification

[Explain choices and tradeoffs for Linux, Git, React/Vite, Node.js/Express, PostgreSQL, Docker Compose, and Kubernetes based on your actual implementation.]

## Linux administration implementation

### Objective
[State the Linux administration outcome you intended.]

### Activities performed
[Describe only actions you actually performed: users/groups, directories, ownership/mode, systemd lifecycle, and security settings.]

### Evidence
[Insert real commands and terminal outputs showing your own username and hostname. Add numbered screenshots with captions. Include the exact shell script and relevant service file, and state exit codes.]

### Results obtained
[Record observed user/group, permission, and service state.]

### Verification performed
[Commands and actual results, such as `id`, `stat`, `systemctl status fleettrack`, and `journalctl -u fleettrack`.]

## Networking implementation

### Objective
[State the connectivity objective.]

### Activities performed
[Describe actual hostname/IP configuration, routes, service bindings/firewall rules, port checks, and any troubleshooting.]

### Evidence
[Paste your real output from `scripts/check-network.sh`, `hostname`, `ip -brief address`, `ip route`, `ss -lnt`, and HTTP requests. Include numbered screenshots.]

### Results obtained
[State actual addressing and reachable/unreachable ports.]

### Verification performed
[Show actual successful and failed connectivity checks and explain the meaning of each.]

## Version control implementation

### Objective
[State the collaboration and change-tracking objective.]

### Activities performed
[Record repository initialization/creation, branch names, meaningful commits, merge operation, and conflict resolution if applicable.]

### Evidence
[Paste your genuine `git log --oneline --graph --all`, `git branch -avv`, and merge output. Add numbered screenshots.]

### Results obtained
[Describe verified history and branch state.]

### Verification performed
[Show `git status`, relevant commit IDs, and any checks run after merging.]

## Containerization implementation

### Objective
[State the packaging and repeatable deployment objective.]

### Activities performed
[Describe image builds, Compose deployment, configuration, persistence, security, and troubleshooting actually completed.]

### Evidence
[Include the actual Dockerfiles and Compose file; paste real `docker compose config`, `docker compose build`, `docker compose ps`, image, and log output. Include numbered screenshots.]

### Results obtained
[Record actual image IDs/tags, container state, bound ports, and database persistence result.]

### Verification performed
[Show real health/API requests and any container troubleshooting with resolution.]

## Kubernetes orchestration implementation

### Objective
[State the desired orchestration outcome.]

### Activities performed
[Record cluster/context used, image loading/publishing, manifest configuration, apply, scaling, rollout, and troubleshooting actually performed.]

### Evidence
[Include your applied YAML and real `kubectl get deployments,pods,services,pvc`, rollout, scaling, and event output. Include numbered screenshots.]

### Results obtained
[Record actual replica counts, readiness, service type/address, and storage claim status.]

### Verification performed
[Show real endpoint checks, config/secret verification without revealing secret values, and scale/rollout results.]

## Testing and validation

### Objective
[State the behavior and deployment properties tested.]

### Activities performed
[Describe real API/UI, negative, availability, persistence, and performance checks.]

### Evidence
[Include actual `npm --prefix backend test` output, API responses, browser screenshots numbered and captioned, deployment state, and measured observations.]

### Results obtained
[Report pass/fail counts and actual measured values; do not estimate results.]

### Verification performed
[List reproducible commands and the observed expected/actual result.]

## Challenges encountered and solutions applied

[For each issue: observed symptom, evidence, root cause, change made, and retest result.]

## Reflection and lessons learned

[In first person, explain what you learned, what you would change with more time, limitations, and one concrete improvement.]

## Conclusion

[Summarize what you personally completed and verified, remaining limitations, and whether the objectives were met.]

## Evidence index

[List each numbered screenshot with caption, date/time, and the report subsection where it is discussed. Remove this index if your submission format embeds the captions inline.]