import type { DiagramType } from './types.ts';

export type TemplateCategory =
  | 'flowchart'
  | 'arabic-first'
  | 'orgchart'
  | 'mindmap'
  | 'gantt'
  | 'erd'
  | 'architecture';

export interface DiagramTemplateSpec {
  id: string;
  category: TemplateCategory;
  diagramType: DiagramType;
  themeId: string;
  rtl: boolean;
  titleAr: string;
  titleEn: string;
  code: string;
}

export const DIAGRAM_TEMPLATES: readonly DiagramTemplateSpec[] = [
  // 1-6: Arabic-First & RTL Native Templates
  {
    id: 'ar-approval-flow',
    category: 'arabic-first',
    diagramType: 'flowchart',
    themeId: 'emerald-gulf',
    rtl: true,
    titleAr: 'مسار اعتماد الطلبات والموافقات',
    titleEn: 'Arabic Order & Approval Workflow',
    code: `flowchart RL
    A(["استلام الطلب #١٠٢٤"]) --> B{"اكتمال البيانات؟"}
    B -->|"نعم"| C["الحالة: pending — مراجعة المدير"]
    B -->|"لا"| D["إشعار العميل للتعديل"]
    D --> A
    C --> E{"اعتماد نهائي؟"}
    E -->|"موافقة"| F(["طلب #1024 — approved"])
    E -->|"رفض"| G(["إغلاق الطلب مع السبب"])`,
  },
  {
    id: 'ar-org-tech-company',
    category: 'arabic-first',
    diagramType: 'orgchart',
    themeId: 'royal-navy',
    rtl: true,
    titleAr: 'الهيكل التنظيمي لشركة تقنية',
    titleEn: 'Arabic Tech Company Org Chart',
    code: `الاسم,المسمى,المدير,القسم
أحمد المنصور,الرئيس التنفيذي,,الإدارة العليا
سارة العتيبي,مديرة الهندسة والتقنية,أحمد المنصور,الهندسة
خالد الشريف,مدير المنتجات,أحمد المنصور,المنتج
نورة الحربي,رئيسة التسويق والنمو,أحمد المنصور,النمو
عمر الزهراني,قائد فريق الواجهات,سارة العتيبي,الهندسة
ريم القحطاني,مهندسة البنية السحابية,سارة العتيبي,الهندسة
ياسر الدوسري,مصمم تجربة المستخدم,خالد الشريف,المنتج`,
  },
  {
    id: 'ar-mindmap-launch',
    category: 'arabic-first',
    diagramType: 'mindmap',
    themeId: 'obsidian-gold',
    rtl: true,
    titleAr: 'خريطة ذهنية لإطلاق مشروع رقمي',
    titleEn: 'Arabic Product Launch Mind Map',
    code: `mindmap
  root((إطلاق المنصة الرقمية))
    التطوير التقني
      تجهيز السيرفرات
      اختبارات الأداء
      توثيق الواجهة
    التسويق والمحتوى
      حملة الإطلاق
      صفحة الهبوط
      شركاء المحتوى
    العمليات والدعم
      فريق خدمة العملاء
      دليل الاستخدام`,
  },
  {
    id: 'ar-gantt-ramadan',
    category: 'arabic-first',
    diagramType: 'gantt',
    themeId: 'emerald-gulf',
    rtl: true,
    titleAr: 'خطة مشروع بالجدول الزمني والهجري',
    titleEn: 'Arabic Project Gantt (Hijri & Fri-Sat)',
    code: `gantt
    title خطة إطلاق التوسع الإقليمي
    dateFormat YYYY-MM-DD
    section التخطيط والتحليل
    دراسة السوق الخليجي :done, m1, 2027-01-03, 5d
    اعتماد الميزانية :milestone, m2, after m1, 1d
    section التنفيذ والتطوير
    تعريب المنصة RTL :active, m3, after m2, 8d
    ربط بوابات الدفع :m4, after m3, 6d
    section الإطلاق
    اختبارات القبول النهائية :m5, after m4, 4d`,
  },
  {
    id: 'ar-ecommerce-swimlane',
    category: 'arabic-first',
    diagramType: 'flowchart',
    themeId: 'midnight-violet',
    rtl: true,
    titleAr: 'مسار المتجر الإلكتروني والشحن (Swimlane)',
    titleEn: 'Arabic E-Commerce Swimlanes',
    code: `flowchart RL
    subgraph lane1 ["المتجر والعميل"]
      S1(["إتمام السلة"]) --> S2["الدفع الإلكتروني"]
    end
    subgraph lane2 ["المستودع والتجهيز"]
      W1["تحضير الشحنة"] --> W2{"توفر المخزون؟"}
    end
    subgraph lane3 ["شركة التوصيل"]
      D1["شحن سريع 24 ساعة"] --> D2(["تسليم العميل"])
    end
    S2 --> W1
    W2 -->|"متوفر"| D1`,
  },
  {
    id: 'ar-customer-journey',
    category: 'arabic-first',
    diagramType: 'timeline',
    themeId: 'warm-terracotta',
    rtl: true,
    titleAr: 'رحلة العميل بالعربية (Timeline)',
    titleEn: 'Arabic Customer Journey Timeline',
    code: `timeline
    title مراحل تجربة العميل
    الوعي : الإعلان الرقمي : البحث والمقارنة
    التسجيل : إنشاء الحساب : تفعيل البريد
    الاستخدام : إكمال أول مشروع : دعوة الفريق
    الولاء : الترقية للباقة السنوية : ترشيح الأصدقاء`,
  },

  // 7-15: Flowcharts & Processes
  {
    id: 'approval-workflow',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'studio-light',
    rtl: false,
    titleAr: 'تدفق اعتماد الطلبات',
    titleEn: 'Approval Workflow',
    code: `flowchart TD
    Start(["Submit Request"]) --> Validate{"Meets Policy?"}
    Validate -->|"Yes"| Manager["Manager Review"]
    Validate -->|"No"| Revise["Return for Edits"]
    Revise --> Start
    Manager --> Finance{"Budget > $5K?"}
    Finance -->|"Yes"| CFO["CFO Sign-off"]
    Finance -->|"No"| Approved(["Approved & Paid"])
    CFO --> Approved`,
  },
  {
    id: 'customer-onboarding',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'midnight-violet',
    rtl: false,
    titleAr: 'تدفق تسجيل وتأهيل العملاء',
    titleEn: 'User Onboarding Flow',
    code: `flowchart LR
    A(["Sign Up"]) --> B{"Verify Email"}
    B -->|"Verified"| C["Setup Workspace"]
    C --> D["Invite Teammates"]
    D --> E["Complete First Task"]
    E --> F(["Activated User"])`,
  },
  {
    id: 'incident-response',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'cyber-cyan',
    rtl: false,
    titleAr: 'خطة الاستجابة للحوادث التقنية',
    titleEn: 'Incident Response Runbook',
    code: `flowchart TD
    Alert(["Pager Alert Triggered"]) --> Triage{"Severity P1?"}
    Triage -->|"Yes"| WarRoom["Open Incident Channel"]
    Triage -->|"No"| Queue["Assign On-Call Ticket"]
    WarRoom --> Mitigate["Rollback / Failover"]
    Mitigate --> Verify{"Metrics Healthy?"}
    Verify -->|"Yes"| Postmortem["Write RCA & Action Items"]
    Verify -->|"No"| Escalate["Escalate to SRE Lead"]`,
  },
  {
    id: 'sales-funnel',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'obsidian-gold',
    rtl: false,
    titleAr: 'قمع المبيعات والتحويل',
    titleEn: 'B2B Sales Funnel',
    code: `flowchart TD
    Lead[/"Inbound Lead"/] --> Qualify{"MQL Qualified?"}
    Qualify -->|"Yes"| Demo["Product Demo Call"]
    Qualify -->|"No"| Nurture["Automated Drip Campaign"]
    Demo --> Proposal["Send Custom Proposal"]
    Proposal --> Close{"Signed Contract?"}
    Close -->|"Won"| Onboard(["Customer Success Handoff"])`,
  },
  {
    id: 'user-auth-flow',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'royal-navy',
    rtl: false,
    titleAr: 'تدفق تسجيل الدخول والأمان',
    titleEn: 'Auth & MFA User Flow',
    code: `flowchart LR
    U(["Login Screen"]) --> Cred{"Valid Password?"}
    Cred -->|"No"| Retry["Show Error & Rate Limit"]
    Cred -->|"Yes"| MFA{"MFA Enabled?"}
    MFA -->|"Yes"| OTP["Verify TOTP Code"]
    MFA -->|"No"| Token[("Issue Session Token")]
    OTP --> Token`,
  },
  {
    id: 'swimlane-support',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'nordic-paper',
    rtl: false,
    titleAr: 'مسار الدعم الفني (Swimlane)',
    titleEn: 'Cross-Team Support Swimlane',
    code: `flowchart LR
    subgraph Customer ["Customer"]
      C1(["Open Ticket"]) --> C2["Confirm Fix"]
    end
    subgraph Support ["Tier-1 Support"]
      S1["Reproduce Issue"] --> S2{"Bug Found?"}
    end
    subgraph Engineering ["Engineering"]
      E1["Deploy Hotfix"]
    end
    C1 --> S1
    S2 -->|"Yes"| E1
    E1 --> C2`,
  },
  {
    id: 'bpmn-order-fulfillment',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'medical-teal',
    rtl: false,
    titleAr: 'تجهيز الطلبات (BPMN-lite)',
    titleEn: 'Order Fulfillment (BPMN-lite)',
    code: `flowchart LR
    subgraph Sales ["Order Intake"]
      O1(["Order Received"]) --> O2["Check Credit"]
    end
    subgraph Warehouse ["Warehouse"]
      W1["Pick & Pack Items"] --> W2["Print Shipping Label"]
    end
    subgraph Logistics ["Courier"]
      L1["Dispatch Carrier"] --> L2(["Delivered"])
    end
    O2 --> W1
    W2 --> L1`,
  },
  {
    id: 'ci-cd-pipeline',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'forest-slate',
    rtl: false,
    titleAr: 'خط نشر البرمجيات CI/CD',
    titleEn: 'CI/CD Release Pipeline',
    code: `flowchart LR
    Push(["Git Push"]) --> Lint["Typecheck & Lint"]
    Lint --> Test["Unit & E2E Tests"]
    Test --> Build["Container Build"]
    Build --> Staging["Deploy Staging"]
    Staging --> Gate{"QA Approval"}
    Gate -->|"Pass"| Prod(["Production Rollout"])`,
  },
  {
    id: 'ai-rag-pipeline',
    category: 'flowchart',
    diagramType: 'flowchart',
    themeId: 'midnight-violet',
    rtl: false,
    titleAr: 'تدفق معالجة البيانات والبحث الذكي',
    titleEn: 'Document Search & Indexing Flow',
    code: `flowchart LR
    Doc[/"Raw Documents"/] --> Chunk["Split Chunks"]
    Chunk --> Embed["Generate Embeddings"]
    Embed --> VectorDB[("Vector Index")]
    Query(["User Query"]) --> Search["Hybrid Search"]
    VectorDB --> Search
    Search --> Answer(["Verified Response"])`,
  },

  // 16-19: Org Charts
  {
    id: 'org-startup',
    category: 'orgchart',
    diagramType: 'orgchart',
    themeId: 'studio-light',
    rtl: false,
    titleAr: 'الهيكل التنظيمي لشركة ناشئة',
    titleEn: 'Startup Org Chart (CSV)',
    code: `name,title,manager,department
Lina Morales,CEO & Co-Founder,,Executive
Tariq Hassan,CTO & Co-Founder,Lina Morales,Engineering
Maya Chen,Head of Design,Lina Morales,Design
David Kim,VP Growth,Lina Morales,Marketing
Omar Farooq,Senior Backend Engineer,Tariq Hassan,Engineering
Elena Popova,Frontend Lead,Tariq Hassan,Engineering
Nadia Saleh,Product Designer,Maya Chen,Design`,
  },
  {
    id: 'org-enterprise',
    category: 'orgchart',
    diagramType: 'orgchart',
    themeId: 'royal-navy',
    rtl: false,
    titleAr: 'هيكل تنظيمي لمؤسسة كبرى',
    titleEn: 'Enterprise Org Chart',
    code: `name,title,manager,department
Claire Vance,Chief Executive Officer,,Executive
Marcus Reed,Chief Operating Officer,Claire Vance,Operations
Hana Sato,Chief Technology Officer,Claire Vance,Technology
Rami Haddad,Chief Financial Officer,Claire Vance,Finance
Samira Benali,VP Platform Engineering,Hana Sato,Technology
Lucas Meyer,VP Data & Security,Hana Sato,Technology
Amira Mansour,Director of Accounting,Rami Haddad,Finance
Jonas Lind,Director of Logistics,Marcus Reed,Operations`,
  },
  {
    id: 'org-matrix',
    category: 'orgchart',
    diagramType: 'orgchart',
    themeId: 'rose-quartz',
    rtl: false,
    titleAr: 'هيكل تنظيمي مصفوفي (خطوط منقطة)',
    titleEn: 'Matrix Org Chart (Dotted Lines)',
    code: `name,title,manager,department,matrix
Alex Mercer,VP Product,,Product,
Priya Nair,Director of Engineering,,Engineering,
Zaid Al-Harbi,Checkout Squad Lead,Alex Mercer,Product,Priya Nair
Chloe Martin,Analytics Lead,Alex Mercer,Product,Priya Nair
Kenji Tanaka,Platform Architect,Priya Nair,Engineering,`,
  },
  {
    id: 'org-clinic',
    category: 'orgchart',
    diagramType: 'orgchart',
    themeId: 'medical-teal',
    rtl: false,
    titleAr: 'الهيكل الإداري والطبي لعيادة',
    titleEn: 'Medical Clinic Org Structure',
    code: `name,title,manager,department
Dr. Faisal Karim,Medical Director,,Leadership
Dr. Layla Mansour,Head of Internal Medicine,Dr. Faisal Karim,Clinical
Dr. Hannah Brooks,Dental Lead,Dr. Faisal Karim,Dental
Sami Nassar,Nursing Supervisor,Dr. Faisal Karim,Nursing
Mona Adel,Lab & Diagnostics Manager,Dr. Layla Mansour,Diagnostics`,
  },

  // 20-23: Mind Maps
  {
    id: 'mindmap-project-plan',
    category: 'mindmap',
    diagramType: 'mindmap',
    themeId: 'midnight-violet',
    rtl: false,
    titleAr: 'خريطة ذهنية لخطة المشروع',
    titleEn: 'Project Plan Mind Map',
    code: `mindmap
  root((Q2 Launch Plan))
    Discovery
      User Interviews
      Competitor Audit
      Success Metrics
    Execution
      Core Architecture
      QA Automation
      Security Review
    Go To Market
      Launch Video
      Partner Outreach
      Help Docs`,
  },
  {
    id: 'mindmap-study-guide',
    category: 'mindmap',
    diagramType: 'mindmap',
    themeId: 'nordic-paper',
    rtl: false,
    titleAr: 'خريطة ذهنية للمذاكرة والدراسة',
    titleEn: 'Study & Exam Prep Mind Map',
    code: `mindmap
  root((System Design))
    Scalability
      Load Balancers
      Horizontal Sharding
      CDN Caching
    Reliability
      Replication
      Circuit Breakers
      Rate Limiting
    Observability
      Structured Logs
      Distributed Traces`,
  },
  {
    id: 'mindmap-brainstorm',
    category: 'mindmap',
    diagramType: 'mindmap',
    themeId: 'warm-terracotta',
    rtl: false,
    titleAr: 'عصف ذهني للأفكار والمحتوى',
    titleEn: 'Content Strategy Brainstorm',
    code: `mindmap
  root((Content Growth))
    Organic SEO
      Interactive Tools
      Comparison Guides
      Case Studies
    Video & Social
      Short Tutorials
      Founder Stories
    Community
      Templates Gallery
      Weekly Newsletter`,
  },
  {
    id: 'mindmap-markdown-outline',
    category: 'mindmap',
    diagramType: 'mindmap',
    themeId: 'forest-slate',
    rtl: false,
    titleAr: 'مخطط من قائمة Markdown متداخلة',
    titleEn: 'Markdown Outline to Mind Map',
    code: `# Annual Strategy 2027
- Product Velocity
  - Offline Engine
  - Faster Exports
- Global Expansion
  - Arabic & Urdu RTL
  - European Partners
- Operational Discipline
  - Zero Downtime SLA`,
  },

  // 24-27: Gantt & Timelines
  {
    id: 'gantt-software-launch',
    category: 'gantt',
    diagramType: 'gantt',
    themeId: 'studio-light',
    rtl: false,
    titleAr: 'جدول جانت لإطلاق تطبيق',
    titleEn: 'Software Release Gantt Chart',
    code: `gantt
    title Mobile App v3 Release Schedule
    dateFormat  YYYY-MM-DD
    section Research & UX
    Wireframes & Flows :done, des1, 2027-01-04, 6d
    Design System Signoff :milestone, ms1, after des1, 1d
    section Engineering
    API & Sync Layer :active, dev1, after ms1, 10d
    Offline Worker Cache :dev2, after ms1, 8d
    Integration & QA :qa1, after dev1 dev2, 5d
    section Launch
    App Store Release :milestone, rel, after qa1, 1d`,
  },
  {
    id: 'gantt-marketing-campaign',
    category: 'gantt',
    diagramType: 'gantt',
    themeId: 'rose-quartz',
    rtl: false,
    titleAr: 'جدول حملة تسويقية متكاملة',
    titleEn: 'Marketing Campaign Gantt',
    code: `gantt
    title Global Brand Campaign
    dateFormat  YYYY-MM-DD
    section Creative
    Campaign Messaging :done, c1, 2027-02-01, 5d
    Video Production :active, c2, after c1, 9d
    section Distribution
    Paid Media Setup :d1, after c1, 4d
    Launch Day :milestone, d2, after c2 d1, 1d`,
  },
  {
    id: 'timeline-product-roadmap',
    category: 'gantt',
    diagramType: 'timeline',
    themeId: 'royal-navy',
    rtl: false,
    titleAr: 'الجدول الزمني لخارطة المنتج',
    titleEn: 'Product Release Timeline',
    code: `timeline
    title 2027 Product Milestones
    Q1 2027 : Core Engine v2 : Arabic RTL Upgrade
    Q2 2027 : Offline PWA Mode : Team Templates
    Q3 2027 : Enterprise Exports : Print PDF Tiling
    Q4 2027 : Plugin SDK : Global Localization`,
  },
  {
    id: 'timeline-company-history',
    category: 'gantt',
    diagramType: 'timeline',
    themeId: 'obsidian-gold',
    rtl: false,
    titleAr: 'محطات نمو الشركة عبر الزمن',
    titleEn: 'Company Growth Timeline',
    code: `timeline
    title Milestone History
    2024 : Founded in Dubai : First 10K Users
    2025 : Seed Round : Launch of Document Suite
    2026 : 1M Monthly Users : Zero-Upload Architecture
    2027 : Enterprise Diagram Studio : 16 Languages`,
  },

  // 28-30: ERD & Architecture
  {
    id: 'erd-ecommerce',
    category: 'erd',
    diagramType: 'erd',
    themeId: 'royal-navy',
    rtl: false,
    titleAr: 'مخطط قاعدة بيانات متجر إلكتروني (ERD)',
    titleEn: 'E-Commerce Database ERD',
    code: `erDiagram
    CUSTOMER {
        uuid id PK
        string full_name
        string email UK
    }
    ORDER {
        uuid id PK
        uuid customer_id FK
        decimal total_amount
        string status
    }
    LINE_ITEM {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        int quantity
    }
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--o{ LINE_ITEM : contains`,
  },
  {
    id: 'erd-saas-tenant',
    category: 'erd',
    diagramType: 'erd',
    themeId: 'midnight-violet',
    rtl: false,
    titleAr: 'مخطط قاعدة بيانات SaaS متعدد الجهات',
    titleEn: 'Multi-Tenant SaaS ERD',
    code: `erDiagram
    ORGANIZATION {
        uuid id PK
        string slug UK
        string plan_tier
    }
    USER {
        uuid id PK
        uuid org_id FK
        string role
    }
    PROJECT {
        uuid id PK
        uuid org_id FK
        string title
    }
    ORGANIZATION ||--o{ USER : employs
    ORGANIZATION ||--o{ PROJECT : owns`,
  },
  {
    id: 'system-arch-lite',
    category: 'architecture',
    diagramType: 'flowchart',
    themeId: 'cyber-cyan',
    rtl: false,
    titleAr: 'معمارية نظام سحابي مبسطة',
    titleEn: 'Cloud System Architecture Lite',
    code: `flowchart LR
    Client(["Browser / Mobile"]) --> CDN["Edge CDN & WAF"]
    CDN --> API["API Gateway"]
    API --> Auth["Auth Service"]
    API --> Worker["Background Workers"]
    Worker --> DB[("Primary PostgreSQL")]
    Worker --> Cache[("Redis Cache")]`,
  },

  // 31-32: Read-Only Mermaid Showcase Types
  {
    id: 'mermaid-sequence-demo',
    category: 'architecture',
    diagramType: 'mermaid-readonly',
    themeId: 'midnight-violet',
    rtl: false,
    titleAr: 'مخطط التسلسل (Sequence Diagram)',
    titleEn: 'Sequence Diagram (Mermaid View)',
    code: `sequenceDiagram
    participant U as User
    participant App as Browser Studio
    participant Worker as Layout Worker
    U->>App: Edit Mermaid / Nodes
    App->>Worker: Compute Layout
    Worker-->>App: Coordinates Ready
    App-->>U: Render Crisp SVG`,
  },
  {
    id: 'mermaid-state-demo',
    category: 'architecture',
    diagramType: 'mermaid-readonly',
    themeId: 'studio-light',
    rtl: false,
    titleAr: 'مخطط الحالات (State Machine)',
    titleEn: 'State Diagram (Mermaid View)',
    code: `stateDiagram-v2
    [*] --> Draft
    Draft --> InReview : Submit
    InReview --> Approved : Sign Off
    InReview --> Draft : Request Changes
    Approved --> [*]`,
  },
];

export const FEATURED_EXAMPLE_IDS = [
  'ar-approval-flow',
  'org-startup',
  'gantt-software-launch',
] as const;
