import {
  Building2,
  Award,
  BarChart3,
  CalendarCheck,
  Clock,
  CreditCard,
  FileBarChart,
  FileStack,
  FileText,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Mail,
  Megaphone,
  MessageSquare,
  PlayCircle,
  SlidersHorizontal,
  Trophy,
  UploadCloud,
  User,
  UserCog,
  Users,
} from "lucide-react";

import type { NavItem } from "@/components/portal/PortalDashboardLayout";

export const agentNavigation: NavItem[] = [
  { title: "Dashboard", href: "/portal/agent/dashboard", icon: <LayoutDashboard /> },
  { title: "Assigned work", href: "/portal/assignments", icon: <Building2 /> },
  { title: "My Applicants", href: "/portal/agent/applicants", icon: <Users /> },
  { title: "Upload Documents", href: "/portal/agent/upload-documents", icon: <UploadCloud /> },
  { title: "Payment", href: "/portal/agent/payment", icon: <CreditCard /> },
  { title: "Book Appointment", href: "/portal/agent/booking", icon: <CalendarCheck /> },
  { title: "Rewards", href: "/portal/agent/rewards", icon: <Trophy /> },
  { title: "Marketing", href: "/portal/agent/marketing", icon: <Megaphone /> },
  { title: "Tutorials", href: "/portal/tutorials", icon: <PlayCircle /> },
  { title: "Notifications", href: "/portal/agent/notifications", icon: <MessageSquare /> },
  { title: "Certificate", href: "/portal/agent/certificate", icon: <Award /> },
  { title: "Reports", href: "#", icon: <FileBarChart /> },
  { title: "My Profile", href: "/portal/agent/profile", icon: <User /> },
];

export const applicantNavigation: NavItem[] = [
  { title: "Dashboard", href: "/portal/applicant/dashboard", icon: <LayoutDashboard /> },
  { title: "Assigned work", href: "/portal/assignments", icon: <Building2 /> },
  { title: "Apply", href: "/portal/applicant/application-form?new=1", icon: <FileText /> },
  { title: "Upload Documents", href: "/portal/applicant/upload-documents", icon: <UploadCloud /> },
  { title: "Payment", href: "/portal/applicant/payment", icon: <CreditCard /> },
  { title: "Book Appointment", href: "/portal/applicant/booking", icon: <CalendarCheck /> },
  { title: "Tutorials", href: "/portal/tutorials", icon: <PlayCircle /> },
  { title: "Notifications", href: "/portal/applicant/messages", icon: <MessageSquare /> },
  { title: "Status", href: "/portal/applicant/status", icon: <Clock /> },
  { title: "My Profile", href: "/portal/applicant/profile", icon: <User /> },
];

export const adminNavigation: NavItem[] = [
  { title: "Overview", href: "/portal/admin/dashboard", icon: <LayoutDashboard /> },
  { title: "Applications", href: "/portal/admin/applications", icon: <FileStack /> },
  { title: "Payments", href: "/portal/admin/payments", icon: <CreditCard /> },
  { title: "Partner Rewards", href: "/portal/admin/partner-rewards", icon: <Trophy /> },
  { title: "User Management", href: "/portal/admin/users", icon: <UserCog /> },
  { title: "Analytics", href: "/portal/admin/analytics", icon: <BarChart3 /> },
  { title: "Marketing", href: "/portal/admin/marketing", icon: <Megaphone /> },
  { title: "Global Events", href: "/portal/admin/events", icon: <Globe /> },
  { title: "Tutorials", href: "/portal/tutorials", icon: <PlayCircle /> },
  { title: "Manage videos", href: "/portal/admin/tutorials", icon: <PlayCircle /> },
  { title: "Email Broadcast", href: "/portal/admin/emails", icon: <Mail /> },
  { title: "WhatsApp", href: "/portal/admin/whatsapp", icon: <MessageSquare /> },
  { title: "Organizations", href: "/portal/admin/organizations", icon: <Building2 /> },
  { title: "Form Configs", href: "/portal/admin/form-configs", icon: <SlidersHorizontal /> },
  { title: "Assistant Q&A", href: "/portal/admin/faq", icon: <HelpCircle /> },
  { title: "My Profile", href: "/portal/admin/profile", icon: <User /> },
];

export type PortalRole = "agent" | "applicant" | "admin";

export function navigationForRole(role: string | null | undefined): {
  navigation: NavItem[];
  roleTitle: string;
} {
  const normalized = String(role ?? "").toLowerCase();
  if (normalized === "admin") return { navigation: adminNavigation, roleTitle: "System Admin" };
  if (normalized === "agent") return { navigation: agentNavigation, roleTitle: "Agent" };
  return { navigation: applicantNavigation, roleTitle: "Applicant" };
}
