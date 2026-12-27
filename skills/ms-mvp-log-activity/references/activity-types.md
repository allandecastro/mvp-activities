# MVP portal activity types

Type names as shown in the portal's "Activity Type" list (December 2026). The portal changes
these lists from time to time: when a raw activity returned by `mvp_list_activities` uses another
spelling, trust the portal.

| Type | Use for |
|---|---|
| Blog | Posts on the user's own blog or site |
| Book/E-book | Books and e-books (author or co-author) |
| Article | Written pieces published on a site that is not the user's own: online magazines, Microsoft Learn or Architecture Center pages they authored, community sites |
| Podcast | Podcast episodes as host or guest |
| Webinar/Online Training/Video/Livestream | YouTube videos, recorded or live webinars, online trainings, community calls |
| Content Feedback and Editing | Fixes and reviews of documentation (Learn pull requests, doc issues, feedback through the Learn page button or Microsoft Q&A once the doc repo is retired) |
| Online Support | Answers in forums and Q&A, Super User roles, live expert support at online events |
| Open Source/Project/Sample code/Tools | Public repositories, tools, samples, packages |
| Product Feedback | Feedback to product groups: GitHub issues on Microsoft repos, preview programs, roundtables, feedback sessions, structured feedback emails |
| Mentorship/Coaching | Mentoring people, coaching programs |
| Speaker/Presenter at Microsoft Event | Talks at events organized by Microsoft (the form asks to pick the event in a "Microsoft Events" list; if the event is not in that list, use the third-party type) |
| Speaker/Presenter at Third-party Event | Talks at community or commercial conferences, user groups, meetups |
| User Group Owner | Running a user group or community; also the closest fit for co-organizing a community conference when no organizer type is offered |

MVP Summit: attending is not a contribution by itself; the feedback given in the product group
sessions is. Log it as Product Feedback, one entry per Summit, dated on the first day, with the
public description in general terms ("Product feedback to the Business Applications product groups
during MVP Summit 2026 sessions") and the sessions and topics in the private description. Everything
said at the Summit is under NDA. The same applies to PGIs and to MVP-only sessions at conferences.

There is no dedicated type for LinkedIn or X posts, nor for volunteering or moderating at an event.
For social posts, either log them as Blog when they are substantial technical content with their own
URL, or mention them in the description of the related activity. For moderation, mention it in the
organizer entry or in the private description of the related talk. Do not log a moderation as a talk.

Certifications, internal company work, booth duty for an employer and customer projects are not
community contributions: do not log them.

## Fields seen per form

Common to every form: Activity Type, Primary Technology Area, Additional Technology Areas, Title
(max 100), Description (max 1000), Private Description (max 1000, visible only to the MVP team),
Target Audience, Date, Activity URL.

| Form | Extra fields |
|---|---|
| Article, Blog | Role (Author, Co-Author...), Number of views (from analytics, 0 if it does not apply), Quantity |
| Speaker/Presenter at Microsoft Event | In-person attendees (observed, for the session), Livestream views (observed, 0 if none), Microsoft Events (pick the event) |
| Speaker/Presenter at Third-party Event | In-person attendees, Livestream views |
| Webinar/Online Training/Video/Livestream | Views (live and on-demand), number of sessions, role |
| Open Source/Project/Sample code/Tools | Role, Quantity, reach if asked |

These come from forms observed by users; the raw activity from the portal is the authority on
field names.

## Dates

- Talks: the day the session was delivered, not the first day of the event.
- Content: the day it became public.
- Repositories: the day the repository or package became public.
- Series (one entry that groups several contributions, such as a quarter of posts): the date of the
  last one. A single contribution keeps its own date, even when follow-ups came later.
- The annual review counts a fixed contribution period, 1 April to 31 March, so an activity's date
  decides which review it belongs to
  ([guidance](https://learn.microsoft.com/en-us/mvp/contributing/how-to-share), MVP sign-in needed).

## Technology areas (portal values)

Read from the portal's Add activity form on 21 Dec 2026 (94 values, same list for every type). Use them
exactly as written; the portal stores the text as is. Check this list instead of opening the form.

- Developer: .NET, C++, Developer Security, Developer Tools, DevOps, Java, Python, Web Development
- Microsoft 365: Access, Clipchamp, Excel, Exchange, Loop, M365 Copilot, M365 Copilot Extensibility,
  M365 Development, Mesh, Microsoft 365, Microsoft Graph, Microsoft Teams, Microsoft Viva, OneDrive,
  OneNote, Outlook, Planner, PowerPoint, SharePoint, Visio, Word
- Business Applications: AI ERP, Business Central, Copilot Studio, Customer Experience,
  Customer Service, Power Apps, Power Automate, Power Pages
- Data Platform: Analysis Services, Azure Arc (Arc SQL Server, Arc SQL MI), Azure Cosmos DB,
  Azure Database for MySQL, Azure Database for PostgreSQL, Azure SQL (Database, Pools, Serverless,
  Hyperscale, Managed Instance, Virtual Machines), Data Integration, Database Development & DevOps,
  Fabric Analytics, Microsoft Fabric, Microsoft Purview - Data Governance, OneLake, Paginated
  Operational Reports (RDL), Power BI, Real-Time Intelligence, SQL Server (on Windows, Linux,
  Containers), SQL Server ML Services, Tools & Connectivity
- Azure: Azure Application PaaS, Azure Compute Infrastructure, Azure HPC & AI Infrastructure,
  Azure Hybrid & Migration, Azure Infrastructure as Code, Azure Innovation Hub, Azure Integration PaaS,
  Azure Kubernetes and Open Source, Azure Networking, Azure Operations & Management,
  Azure Solutions & Ecosystem, Azure Storage, Azure Well-Architected & Resiliency, PowerShell,
  Azure Edge Devices, Azure IoT Services & Development, Microsoft Foundry
- Windows and devices: Azure Virtual Desktop, Surface, Windows, Windows 365, Windows Design,
  Windows Development
- Security: Cloud Security (Microsoft Defender for Cloud, Azure network security products, GitHub
  Advanced Security), Identity & Access, Microsoft Intune, Microsoft Purview, Microsoft Security
  Copilot, SIEM & XDR (Microsoft Sentinel & Microsoft Defender XDR suite)
- Windows Server and on-premises: Datacenter Management (Group Policy, System Center), Enterprise and
  Platform Security, High Availability, Hyper-V, Linux on Hyper-V, On-premises and Hybrid AKS,
  Container Management, On-Premises Identity, On-Premises Networking, On-Premises Storage,
  Windows Server

Pick the area of the product the contribution is about, not the user's award area: feedback on
declarative agents for Microsoft 365 Copilot (for example the Work IQ Developer Tools) goes under
"M365 Copilot Extensibility", even for a Business Applications MVP. The group names above are for
reading only; the portal shows a flat list.
