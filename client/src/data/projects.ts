export interface ProjectItem {
  id: string;
  title: string;
  stack: string[];
  category: string;
  categories?: string[];
  year: string;
  cover: string;
  summary: string;
  highlights: string[];
  links: {
    repo?: string;
    live?: string;
  };
}

export const fallbackProjects: ProjectItem[] = [
  {
    id: "os-portfolio",
    title: "Portfolio OS — Web Desktop Operating System",
    stack: ["React 19", "TypeScript", "Tailwind CSS v4", "Framer Motion", "Node.js", "Socket.IO"],
    category: "Full-Stack · Web",
    categories: ["Full-Stack", "Web"],
    year: "2026",
    cover: "",
    summary:
      "A production-grade web operating system and interactive developer portfolio. Features draggable multi-instance windows, responsive macOS/Windows docks, real-time live chat with Socket.IO, audio engine with visualizers, interactive retro games, dynamic terminal shell, and live GitHub integration.",
    highlights: [
      "Real-time WebSocket chat with anti-spam, presence, typing indicators, and reactions",
      "Fluid multi-window compositor with maximize, minimize, snap, and z-index ordering",
      "Audio player engine with HTML5 Audio & WebAudio analyzer visualizer",
      "Retro arcade games suite (Block Blast, 2048, Snake, Minesweeper)"
    ],
    links: { repo: "https://github.com/Ememman/OS", live: "https://emman-os-portfolio.com/" }
  },
  {
    id: "devtrack",
    title: "DevTrack — Developer Journey & Productivity Suite",
    stack: ["React", "TypeScript", "Tailwind CSS", "Node.js", "MongoDB", "GitHub API"],
    category: "Full-Stack · Dashboard · Web",
    categories: ["Full-Stack", "Dashboard", "Web"],
    year: "2026",
    cover: "",
    summary:
      "A comprehensive developer analytics and productivity suite that tracks active coding time, foreground app usage, focus sessions, and real-time GitHub output. Combines hourly activity timelines, 24/7 synced contribution graphs, goals, developer journaling, and Monthly/Yearly Wrapped reports.",
    highlights: [
      "Real-time Productivity Score, active tracked time targets, and foreground app/website breakdown",
      "24/7 GitHub synchronization for repositories, commits, merged PRs, issues, and contribution graphs",
      "Hourly activity timeline unifying desktop companion, browser, and GitHub development events",
      "Developer Journey workspace with Focus Sessions, Goals, Achievements, Journal, and Monthly/Yearly Wrapped"
    ],
    links: {
      repo: "https://github.com/Ememman",
      live: "https://devtrack-dun-gamma.vercel.app/"
    }
  },
  {
    id: "reneverse",
    title: "Reneverse — Manhwa, Manga & Manhua Reader",
    stack: ["React", "TypeScript", "Tailwind CSS", "REST API", "Vercel"],
    category: "Full-Stack · Web",
    categories: ["Full-Stack", "Web"],
    year: "2026",
    cover: "",
    summary:
      "A sleek dark-mode reading platform for manhwa, manga, manhua, and comics all in one place. Bookmark favorite series, track chapter reading progress, discover titles via Latest Updates or Surprise Me, and jump back in right where you left off.",
    highlights: [
      "Unified reader catalog covering Manga, Manhwa, Manhua, and Comics with status badges",
      "Personal Library with bookmarking, chapter tracking, and seamless resume reading",
      "Instant keyboard-shortcut title search (/), Latest Updates feed, and Surprise Me discovery",
      "User authentication (Sign in / Join) with responsive dark violet-fuchsia UI live on Vercel"
    ],
    links: {
      repo: "https://github.com/Ememman/reneverse-fe",
      live: "https://reneverse-fe-eight.vercel.app/"
    }
  },
  {
    id: "student-management-system",
    title: "Student Management System — Academic Operations Portal",
    stack: ["React", "TypeScript", "Tailwind CSS", "Node.js", "Authentication"],
    category: "Full-Stack · Web",
    categories: ["Full-Stack", "Web"],
    year: "2026",
    cover: "",
    summary:
      "A modern academic operations and student management web portal built for institutional workflows. Features protected session authentication, persistent sign-in, membership registration, built-in dark/light theme switching, and streamlined student record administration.",
    highlights: [
      "Protected session authentication with persistent sign-in and password visibility controls",
      "Institutional account portal with self-service membership registration",
      "Responsive dark and light mode UI with clean academic operations layout",
      "Deployed live on Vercel for fast global edge delivery"
    ],
    links: {
      repo: "https://github.com/Ememman",
      live: "https://sys-ecru.vercel.app/login"
    }
  },
  {
    id: "student-portal",
    title: "Student Portal — Academic Self-Service Portal",
    stack: ["React", "TypeScript", "Tailwind CSS", "JWT Auth", "Node.js"],
    category: "Full-Stack · Web",
    categories: ["Full-Stack", "Web"],
    year: "2026",
    cover: "",
    summary:
      "Student-facing companion portal for the Student Management ecosystem. Enables enrolled students to sign in with their Student ID or institutional email via student-scoped JWT authentication to view grades, attendance records, billing statements, and campus notices.",
    highlights: [
      "Student-scoped JWT authentication supporting Student ID or institutional email sign-in",
      "Self-service enrolled student account activation flow for first-time portal access",
      "Unified student dashboard for grades, attendance, billing, and campus notices",
      "Dark and light theme switching deployed live on Vercel"
    ],
    links: {
      repo: "https://github.com/Ememman",
      live: "https://student-portal-ten-omega-10.vercel.app/"
    }
  },
  {
    id: "flash-cards",
    title: "Flash-Cards — Interactive Study Platform",
    stack: ["React.js", "Vite", "Tailwind CSS", "JavaScript"],
    category: "Web",
    categories: ["Web"],
    year: "2026",
    cover: "",
    summary:
      "A responsive, modern flashcard application designed to make studying and memorization interactive and seamless. Features card creation, deck organization, flip animations, and quick review cycles.",
    highlights: [
      "Interactive 3D card flip transitions with smooth CSS transforms",
      "Deck organization and categorization with local persistence",
      "Optimized responsive layout for mobile and desktop study sessions"
    ],
    links: { repo: "https://github.com/Ememman/Flash-Cards", live: "https://ememman.github.io/Flash-Cards/" }
  },
  {
    id: "quiz-app",
    title: "Quiz-App — Timed Knowledge Challenge",
    stack: ["React", "Vite", "Tailwind CSS", "JavaScript"],
    category: "Web",
    categories: ["Web"],
    year: "2026",
    cover: "",
    summary:
      "A sleek, browser-based quiz application featuring instant answer validation, 60-second timed challenges, live score tracking, custom Letter 'Q' brand theme, and lifetime performance statistics.",
    highlights: [
      "60-second countdown timer with high-stakes instant feedback",
      "Real-time score calculation and lifetime statistics tracking",
      "Responsive UI with custom dark & orange neon aesthetic"
    ],
    links: { repo: "https://github.com/Ememman/Quiz-App", live: "https://ememman.github.io/Quiz-App/" }
  },
  {
    id: "sandrealee-mobile",
    title: "SandreaLee Salon — Mobile Application",
    stack: ["React Native", "Expo", "Node.js", "Express", "MongoDB", "Socket.IO"],
    category: "Mobile · Full-Stack",
    categories: ["Mobile", "Full-Stack"],
    year: "2025–2026",
    cover: "",
    summary:
      "Comprehensive enterprise full-stack mobile suite for clients and salon staff. Unifies customer booking workflows (stylist selection, calendar scheduling, real-time OTP verification, and payment-proof upload) with staff shift management, GPS-geofenced attendance, and gamified performance leaderboard.",
    highlights: [
      "Customer booking flow with multi-step OTP signup, service picker, and payment receipt scoring",
      "Staff operations portal with GPS-geofenced attendance & real-time shift checklists",
      "Bidirectional WebSocket updates for instantaneous booking confirmations and live alerts",
      "Cross-platform React Native & Expo architecture with offline AsyncStorage synchronization"
    ],
    links: { repo: "https://github.com/Ememman", live: "" }
  },
  {
    id: "sandrealee-website",
    title: "SandreaLee Salon — Website",
    stack: ["React", "Node.js", "Express", "MongoDB", "Tailwind CSS"],
    category: "Web · Full-Stack",
    categories: ["Web", "Full-Stack"],
    year: "2025–2026",
    cover: "",
    summary:
      "Official full-stack marketing website and customer acquisition portal for SandreaLee Salon. Features responsive glassmorphic design, dynamic service catalogs with tiered pricing, online booking inquiries, stylist portfolio showcases, and direct mobile application links.",
    highlights: [
      "Responsive glassmorphism UI with fluid scroll-reveal animations and dark aesthetic",
      "Dynamic service catalog & pricing tiers connected to live MongoDB backend",
      "Interactive testimonials carousel & direct mobile application store links",
      "Full SEO optimization, semantic HTML, and cross-browser responsiveness"
    ],
    links: { repo: "https://github.com/Ememman", live: "" }
  },
  {
    id: "sandrealee-admin",
    title: "SandreaLee Salon — Admin Dashboard",
    stack: ["React", "Node.js", "Express", "MongoDB", "Socket.IO"],
    category: "Dashboard · Full-Stack",
    categories: ["Dashboard", "Full-Stack"],
    year: "2025–2026",
    cover: "",
    summary:
      "Mission-critical full-stack administration portal and business intelligence dashboard. Delivers end-to-end CRUD across salon branches, staff rosters, client appointments, automated payment audit logs, inventory stock alerts, and real-time Socket.IO operational metrics.",
    highlights: [
      "Real-time analytics dashboard with revenue metrics and appointment pipeline",
      "Role-based access control (RBAC) with granular admin & manager permissions",
      "Automated payment-proof scoring system and audit trail verification",
      "WebSocket hub for instant notifications on new bookings and attendance status"
    ],
    links: { repo: "https://github.com/Ememman", live: "" }
  },
  {
    id: "straive-ims",
    title: "Straive IMS — Inventory Management System",
    stack: ["PHP", "MVC", "MySQL", "Custom Router"],
    category: "Web · Full-Stack",
    categories: ["Web", "Full-Stack"],
    year: "2025",
    cover: "",
    summary:
      "A PHP MVC inventory system deployed to live hosting, with environment-based credential switching and a dark, collapsible sidebar UI. Most of the recent work went into tracking down a routing bug on the Deployed Devices module.",
    highlights: [
      "Deployed to InfinityFree with .htaccess routing fixes",
      "Diagnosed a router that only parsed two-segment controller/method paths",
      "Added flat-named controller methods to support nested three-segment routes",
      "Dark sidebar UI: icon-only when collapsed, expands on hover, #FF5000 accent"
    ],
    links: { repo: "https://github.com/Ememman", live: "https://straive-ims.infinityfreeapp.com" }
  }
];
