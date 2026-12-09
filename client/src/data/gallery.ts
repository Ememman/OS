import osImg from "../assets/os.png";
import devtrackImg from "../assets/devtrack.png";
import reneverseImg from "../assets/reneverse.png";
import studentManagementImg from "../assets/student_management_system.png";
import studentPortalImg from "../assets/student_portal.png";
import flashCardsImg from "../assets/flash-cards.png";
import quizAppImg from "../assets/quiz-app.png";

export interface GalleryItem {
  id: string;
  type: "image" | "placeholder";
  tag: string;
  src?: string;
  caption: string;
  status?: string;
  statusBadge?: string;
  description?: string;
}

export const galleryItems: GalleryItem[] = [
  {
    id: "g-os",
    type: "image",
    tag: "Portfolio OS",
    src: osImg,
    caption: "Portfolio OS — Real-time Desktop Web Operating System",
    description: "Production web operating system with draggable multi-instance windows, responsive macOS/Windows docks, dynamic terminal shell, real-time live chat with Socket.IO, audio engine with visualizers, and interactive retro arcade games."
  },
  {
    id: "g-devtrack",
    type: "image",
    tag: "DevTrack",
    src: devtrackImg,
    caption: "DevTrack — Developer Journey & Productivity Suite",
    description: "Full-stack developer analytics and productivity suite featuring active time tracking, Productivity Score, hourly activity timelines, foreground app breakdowns, 24/7 GitHub contribution sync, Focus Sessions, Goals, and Monthly/Yearly Wrapped."
  },
  {
    id: "g-reneverse",
    type: "image",
    tag: "Reneverse",
    src: reneverseImg,
    caption: "Reneverse — Manhwa, Manga & Manhua Reader",
    description: "Dark-mode reading platform for manhwa, manga, manhua, and comics with personal library bookmarks, chapter progress tracking, instant search, Latest Updates feed, and Surprise Me discovery."
  },
  {
    id: "g-student-management",
    type: "image",
    tag: "Student Management",
    src: studentManagementImg,
    caption: "Student Management System — Academic Operations Portal",
    description: "Web-based academic operations and student management portal featuring protected session authentication, persistent sign-in, membership registration, and dark/light theme switching."
  },
  {
    id: "g-student-portal",
    type: "image",
    tag: "Student Portal",
    src: studentPortalImg,
    caption: "Student Portal — Academic Self-Service Portal",
    description: "Student-facing companion portal with student-scoped JWT login (Student ID or email), first-time account activation, and access to grades, attendance, billing, and campus notices."
  },
  {
    id: "g-flash-cards",
    type: "image",
    tag: "Flash-Cards",
    src: flashCardsImg,
    caption: "Flash-Cards — Interactive Study Platform",
    description: "Modern, responsive flashcard platform built with React, Vite, and Tailwind CSS. Features deck organization, 3D card flips with smooth CSS transforms, and rapid review memorization cycles."
  },
  {
    id: "g-quiz-app",
    type: "image",
    tag: "Quiz-App",
    src: quizAppImg,
    caption: "Quiz-App — Timed Knowledge Challenge",
    description: "Timed browser-based challenge platform featuring instant question validation, 60-second countdown timer, live score tracking, custom Letter 'Q' brand theme, and lifetime performance statistics."
  },
  {
    id: "g-straive",
    type: "placeholder",
    tag: "Straive IMS",
    caption: "Straive IMS — Inventory Management System",
    status: "Currently on Enhancement",
    statusBadge: "Deployment Paused",
    description: "PHP MVC inventory system undergoing internal routing refactors and credential environment switching. Production deployment is temporarily paused during architectural enhancements."
  },
  {
    id: "g-sandrealee",
    type: "placeholder",
    tag: "SandreaLee Salon",
    caption: "SandreaLee Salon — Mobile, Website & Dashboard",
    status: "Currently on Development",
    statusBadge: "Full-Stack Ecosystem",
    description: "Award-winning full-stack ecosystem comprising React Native/Expo client & staff mobile apps, public booking website, and real-time administrative operations portal. Screenshot captures and walkthrough media currently on development."
  }
];
