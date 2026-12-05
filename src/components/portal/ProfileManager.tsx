"use client";

import WhatsAppPreferences from "./WhatsAppPreferences";
import React, { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { Card } from "@/components/portal/Card";
import { Button } from "@/components/portal/Button";
import { StatusBadge } from "@/components/portal/StatusBadge";
import {
  User,
  Camera,
  Trash2,
  Lock,
  Building2,
  Mail,
  Phone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  Save,
} from "lucide-react";

// Curated SVG Preset Avatars (8 distinct stylish luxury avatars)
const PRESET_AVATARS = [
  {
    id: "preset_exec_gold",
    label: "Golden Executive",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%230F1B2D'/><circle cx='50' cy='38' r='18' fill='%23C6A96A'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%23C6A96A'/></svg>",
  },
  {
    id: "preset_navy_crest",
    label: "Navy Crest",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%231E293B'/><circle cx='50' cy='38' r='18' fill='%2338BDF8'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%2338BDF8'/></svg>",
  },
  {
    id: "preset_emerald_pro",
    label: "Emerald Consul",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23064E3B'/><circle cx='50' cy='38' r='18' fill='%2334D399'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%2334D399'/></svg>",
  },
  {
    id: "preset_purple_vip",
    label: "Purple Diplomat",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%233B0764'/><circle cx='50' cy='38' r='18' fill='%23C084FC'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%23C084FC'/></svg>",
  },
  {
    id: "preset_amber_star",
    label: "Amber Partner",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23451A03'/><circle cx='50' cy='38' r='18' fill='%23FBBF24'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%23FBBF24'/></svg>",
  },
  {
    id: "preset_cyan_tech",
    label: "Global Agent",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23083344'/><circle cx='50' cy='38' r='18' fill='%2322D3EE'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%2322D3EE'/></svg>",
  },
  {
    id: "preset_rose_elite",
    label: "Elite Ambassador",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%234C0519'/><circle cx='50' cy='38' r='18' fill='%23FB7185'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%23FB7185'/></svg>",
  },
  {
    id: "preset_slate_modern",
    label: "Modern Minimalist",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23111827'/><circle cx='50' cy='38' r='18' fill='%23E5E7EB'/><path d='M22 86 C22 62, 34 56, 50 56 C66 56, 78 62, 78 86 Z' fill='%23E5E7EB'/></svg>",
  },
];

interface ProfileManagerProps {
  role?: "agent" | "applicant" | "admin";
}

export function ProfileManager({ role }: ProfileManagerProps) {
  const { data: session, update: updateSession } = useSession();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form Fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);

  // Agent Specific
  const [companyName, setCompanyName] = useState("");
  const [address, setAddress] = useState("");
  const [businessRegistrationNo, setBusinessRegistrationNo] = useState("");
  const [taxId, setTaxId] = useState("");
  const [directorId, setDirectorId] = useState("");
  const [agentStatus, setAgentStatus] = useState<string>("PENDING");

  // Password Change
  const [changePassword, setChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  // Show Preset Picker
  const [showPresets, setShowPresets] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await fetch("/api/user/profile");
        if (res.ok) {
          const data = await res.json();
          setFirstName(data.firstName || "");
          setLastName(data.lastName || "");
          setEmail(data.email || "");
          setPhone(data.phone || "");
          setAvatar(data.avatar || null);
          setEmailVerified(data.emailVerified || null);
          setCreatedAt(data.createdAt || null);

          if (data.agent) {
            setCompanyName(data.agent.companyName || "");
            setAddress(data.agent.address || "");
            setBusinessRegistrationNo(data.agent.businessRegistrationNo || "");
            setTaxId(data.agent.taxId || "");
            setDirectorId(data.agent.directorId || "");
            setAgentStatus(data.agent.status || "PENDING");
          }
        }
      } catch (err) {
        console.error("Failed to load profile", err);
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  // Compute Initials
  const initials =
    `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase() ||
    session?.user?.name?.[0]?.toUpperCase() ||
    "U";

  // Handle Image Upload & Canvas Compression to Crisp 400x400 JPEG
  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Image is larger than 5MB. Please choose a smaller image.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const size = 400; // 400x400 square avatar
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        if (ctx) {
          // Center crop calculation
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;

          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
          setAvatar(dataUrl);
          setShowPresets(false);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessToast(null);

    if (changePassword) {
      if (!currentPassword) {
        setErrorMessage("Please enter your current password to set a new password.");
        return;
      }
      if (newPassword.length < 6) {
        setErrorMessage("New password must be at least 6 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMessage("New password and confirmation do not match.");
        return;
      }
    }

    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        firstName,
        lastName,
        phone: phone || null,
        avatar: avatar || null,
      };

      if (role === "agent") {
        payload.companyName = companyName || null;
        payload.address = address || null;
        payload.businessRegistrationNo = businessRegistrationNo || null;
        payload.taxId = taxId || null;
        payload.directorId = directorId || null;
      }

      if (changePassword && newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile");
      }

      // Update NextAuth Client Session so header avatar updates in real-time
      await updateSession?.({ image: avatar });

      setSuccessToast("Profile changes saved successfully!");
      if (changePassword) {
        setChangePassword(false);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }

      // Auto dismiss toast after 4s
      setTimeout(() => setSuccessToast(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update profile";
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-3 border-[#C6A96A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-500 font-semibold tracking-wider uppercase">Loading Profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Profile & Account Settings</h1>
          <p className="text-gray-500 text-sm mt-1 font-medium">
            Manage your personal profile picture, contact details, agency credentials, and password.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#0F1B2D] text-[#C6A96A] border border-[#C6A96A]/30 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#C6A96A]" />
            {role?.toUpperCase() || "ACCOUNT"} PORTAL
          </span>
        </div>
      </div>

      {/* Success & Error Notifications */}
      {successToast && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successToast}</span>
          </div>
          <button onClick={() => setSuccessToast(null)} className="text-emerald-700 hover:text-emerald-900 text-xs font-bold">
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm font-semibold flex items-center justify-between shadow-sm animate-in fade-in">
          <div className="flex items-center space-x-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-red-700 hover:text-red-900 text-xs font-bold">
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-8">
        {/* SECTION 1: PROFILE PICTURE SELECTOR */}
        <Card className="p-6 sm:p-8 border-0 ring-1 ring-gray-200 shadow-sm overflow-hidden">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            {/* Avatar Preview */}
            <div className="relative group shrink-0">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden bg-[#0F1B2D] border-4 border-white shadow-xl ring-2 ring-gray-100 flex items-center justify-center">
                {avatar ? (
                  <img src={avatar} alt="Profile Avatar" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl font-black text-[#C6A96A] tracking-wider">{initials}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-1 right-1 p-2 bg-[#0F1B2D] text-white hover:text-[#C6A96A] rounded-full shadow-md hover:scale-105 transition-all border-2 border-white cursor-pointer"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {/* Avatar Actions & Info */}
            <div className="flex-1 text-center sm:text-left space-y-3">
              <div>
                <h2 className="text-xl font-bold text-gray-900 tracking-tight">
                  {firstName || lastName ? `${firstName} ${lastName}`.trim() : "Your Profile Picture"}
                </h2>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  Upload a photo (PNG, JPG, WebP up to 5MB) or choose from our curated luxury avatar presets.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageFile}
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-semibold text-xs border-gray-300 hover:border-gray-400"
                >
                  <Camera className="w-3.5 h-3.5 mr-1.5" />
                  Upload Photo
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPresets(!showPresets)}
                  className={`font-semibold text-xs ${showPresets ? "border-[#C6A96A] text-[#C6A96A] bg-[#C6A96A]/10" : "border-gray-300"}`}
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5 text-[#C6A96A]" />
                  Choose Preset
                </Button>

                {avatar && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAvatar(null)}
                    className="font-semibold text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    Remove
                  </Button>
                )}
              </div>

              {/* Preset Gallery Picker */}
              {showPresets && (
                <div className="mt-4 p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-3 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                      Select an Avatar Preset
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPresets(false)}
                      className="text-xs text-gray-400 hover:text-gray-600 font-bold"
                    >
                      Close ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-3">
                    {PRESET_AVATARS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAvatar(preset.url);
                          setShowPresets(false);
                        }}
                        className={`group relative p-1 rounded-xl transition-all ${
                          avatar === preset.url
                            ? "ring-2 ring-[#C6A96A] scale-105"
                            : "hover:scale-105 opacity-80 hover:opacity-100"
                        }`}
                        title={preset.label}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="w-12 h-12 rounded-full shadow-sm mx-auto"
                        />
                        <span className="text-[10px] text-gray-600 font-semibold block text-center mt-1 truncate">
                          {preset.label.split(" ")[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* SECTION 2: PERSONAL INFORMATION */}
        <Card className="p-6 sm:p-8 border-0 ring-1 ring-gray-200 shadow-sm space-y-6">
          <div className="flex items-center space-x-2 border-b border-gray-100 pb-4">
            <User className="w-5 h-5 text-[#C6A96A]" />
            <h2 className="text-lg font-bold text-gray-900 tracking-tight">Personal Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                First Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. John"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Last Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Doe"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  disabled
                  value={email}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-medium text-gray-500 cursor-not-allowed pl-10"
                />
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                {emailVerified && (
                  <span className="absolute right-3 top-2.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Verified
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Email is tied to your login identity and cannot be changed directly.</p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Phone Number
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +995 555 123 456"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A] pl-10"
                />
                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Use the country code if you want to receive WhatsApp updates.</p>
            </div>
          </div>
        </Card>

        {/* SECTION 3: AGENT SPECIFIC BUSINESS DETAILS */}
        {role === "agent" && (
          <Card className="p-6 sm:p-8 border-0 ring-1 ring-gray-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center space-x-2">
                <Building2 className="w-5 h-5 text-[#0F1B2D]" />
                <h2 className="text-lg font-bold text-gray-900 tracking-tight">Agency Business Information</h2>
              </div>
              <StatusBadge status={agentStatus} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Company / Agency Legal Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Global Pathways Education & Visa Consultancy Ltd."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Registered Business Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Official registered company office address..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Business Registration / License No.
                </label>
                <input
                  type="text"
                  value={businessRegistrationNo}
                  onChange={(e) => setBusinessRegistrationNo(e.target.value)}
                  placeholder="e.g. REG-8492049"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Tax Identification Number (TIN / PAN)
                </label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="e.g. TAX-9948271"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Director / Managing Representative ID
                </label>
                <input
                  type="text"
                  value={directorId}
                  onChange={(e) => setDirectorId(e.target.value)}
                  placeholder="e.g. DIR-59281"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                />
              </div>
            </div>
          </Card>
        )}

        {/* SECTION 4: SECURITY & PASSWORD */}
        <Card className="p-6 sm:p-8 border-0 ring-1 ring-gray-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <div className="flex items-center space-x-2">
              <Lock className="w-5 h-5 text-gray-700" />
              <h2 className="text-lg font-bold text-gray-900 tracking-tight">Security & Password</h2>
            </div>
            {!changePassword && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setChangePassword(true)}
                className="text-xs font-semibold"
              >
                Change Password
              </Button>
            )}
          </div>

          {changePassword ? (
            <div className="space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-500 font-medium">
                  Enter your current password to authenticate, then choose your new password.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPasswords(!showPasswords)}
                  className="text-xs font-semibold text-gray-600 hover:text-gray-900 flex items-center space-x-1"
                >
                  {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasswords ? "Hide Passwords" : "Show Passwords"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Current Password
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    New Password
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#C6A96A]/30 focus:border-[#C6A96A]"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setChangePassword(false);
                    setCurrentPassword("");
                    setNewPassword("");
                    setConfirmPassword("");
                  }}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-800"
                >
                  Cancel Password Change
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-500 font-medium">
              Your password was set securely. Click &ldquo;Change Password&rdquo; above to update your credentials.
            </p>
          )}
        </Card>

        {/* SECTION 5: ACCOUNT METADATA & SAVE BUTTON */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-200">
          <div className="text-xs text-gray-400 font-medium">
            Member since:{" "}
            <span className="text-gray-600 font-semibold">
              {createdAt ? new Date(createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Active"}
            </span>
          </div>

          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <Button
              type="submit"
              disabled={saving}
              isLoading={saving}
              className="w-full sm:w-auto px-8 py-2.5 font-bold shadow-md"
            >
              <Save className="w-4 h-4 mr-2" />
              Save Profile Changes
            </Button>
          </div>
        </div>
      </form>
      <WhatsAppPreferences refresh={successToast ?? ""} />
    </div>
  );
}

export default ProfileManager;
