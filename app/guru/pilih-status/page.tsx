"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/ui/page-header";
import Button from "@/components/ui/button";
import LiburPauseScreen from "@/components/absensi/libur-pause-screen";
import { useAuth } from "@/context/AuthContext";
import { getDynamicDateTime, formatTanggalLengkap } from "@/lib/format";
import { formatJamWIB, getTodayWIB } from "@/lib/date";
import {
  getStatusOperasionalHariIni,
  StatusOperasionalHariIni,
} from "@/actions/pengaturan";

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  hadir: { label: "Hadir", color: "text-[#16a34a]" },
  sakit: { label: "Sakit", color: "text-[#16a34a]" },
  izin: { label: "Izin", color: "text-[#16a34a]" },
  dinas: { label: "Dinas Keluar", color: "text-[#2563eb]" },
  tidak_hadir: { label: "Tidak Hadir", color: "text-amber-600" },
};

const statusOptions = [
  {
    id: "hadir",
    label: "Hadir",
    description: "Saya berada di sekolah",
    bgColor: "bg-green-500",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M5 13L9 17L19 7"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: "sakit",
    label: "Sakit",
    description: "Dengan surat keterangan",
    bgColor: "bg-red-500",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 5V12M12 12H19M12 12H5M12 12V19"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "izin",
    label: "Izin",
    description: "Dengan surat izin",
    bgColor: "bg-orange-400",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="7" r="1.5" fill="white" />
        <path
          d="M12 11V17"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: "dinas",
    label: "Dinas Keluar",
    description: "Saya berada di luar sekolah",
    bgColor: "bg-blue-600",
    icon: (
      <span className="text-white font-bold text-lg leading-none">D</span>
    ),
  },
];

export default function PilihStatusPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [isAlreadyAbsen, setIsAlreadyAbsen] = useState<boolean | null>(null);
  const [absenData, setAbsenData] = useState<{
    status: string;
    time: string;
    date: string;
  }>({
    status: "hadir",
    time: "",
    date: "",
  });
  const [statusOperasional, setStatusOperasional] = useState<StatusOperasionalHariIni | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function checkStatus() {
      if (!user?.guru_id) return;
      
      // Validasi: cache hanya berlaku untuk guru yang sama pada hari yang sama
      const cachedGuruId = sessionStorage.getItem("absensi_guru_id");
      const cachedTanggal = sessionStorage.getItem("absensi_tanggal");
      const cachedStatus = (sessionStorage.getItem("absensi_status") || "").toLowerCase();
      const sessCompleted = sessionStorage.getItem("absensi_completed") === "true";
      const dynamic = getDynamicDateTime();
      const todayWIB = getTodayWIB();

      // Jika guru_id berbeda, tanggal berbeda, atau status cache adalah 'tidak_hadir'
      // (harus selalu diverifikasi ulang ke server jika admin memperpanjang jam cut-off), bersihkan cache lama
      if (
        (cachedGuruId && cachedGuruId !== user.guru_id) ||
        (cachedTanggal && cachedTanggal !== todayWIB) ||
        cachedStatus === "tidak_hadir"
      ) {
        sessionStorage.removeItem("absensi_completed");
        sessionStorage.removeItem("absensi_status");
        sessionStorage.removeItem("absensi_time");
        sessionStorage.removeItem("absensi_date");
        sessionStorage.removeItem("absensi_tanggal");
        sessionStorage.removeItem("absensi_guru_id");
      } else if (sessCompleted && cachedGuruId === user.guru_id && cachedTanggal === todayWIB) {
        if (isMounted) {
          setIsAlreadyAbsen(true);
          setAbsenData({
            status: cachedStatus || "hadir",
            time: sessionStorage.getItem("absensi_time") ?? dynamic.time,
            date: sessionStorage.getItem("absensi_date") ?? dynamic.date,
          });
        }
        return;
      }

      try {
        const { cekStatusAbsensiHariIni } = await import("@/actions/presensi");
        const result = await cekStatusAbsensiHariIni(user.guru_id, todayWIB);
        
        if (isMounted) {
          if (result.completed) {
            const dbDate = result.waktu ? new Date(result.waktu) : new Date();
            const timeStr = formatJamWIB(dbDate);
            const dateStr = formatTanggalLengkap(dbDate);
            const resolvedStatus = (result.status || "hadir").toLowerCase();

            // Jangan kunci permanen status 'tidak_hadir' di sessionStorage agar perubahan jam cut-off
            // dari admin langsung terlihat tanpa perlu logout.
            if (resolvedStatus !== "tidak_hadir") {
              sessionStorage.setItem("absensi_completed", "true");
              sessionStorage.setItem("absensi_status", result.status || "hadir");
              sessionStorage.setItem("absensi_guru_id", user.guru_id);
              sessionStorage.setItem("absensi_tanggal", todayWIB);
              sessionStorage.setItem("absensi_time", timeStr);
              sessionStorage.setItem("absensi_date", dateStr);
            } else {
              sessionStorage.removeItem("absensi_completed");
              sessionStorage.removeItem("absensi_status");
              sessionStorage.removeItem("absensi_time");
              sessionStorage.removeItem("absensi_date");
              sessionStorage.removeItem("absensi_tanggal");
              sessionStorage.removeItem("absensi_guru_id");
            }

            setIsAlreadyAbsen(true);
            setAbsenData({
              status: result.status || "hadir",
              time: timeStr,
              date: dateStr,
            });
          } else {
            sessionStorage.removeItem("absensi_completed");
            sessionStorage.removeItem("absensi_status");
            sessionStorage.removeItem("absensi_time");
            sessionStorage.removeItem("absensi_date");
            sessionStorage.removeItem("absensi_tanggal");
            sessionStorage.removeItem("absensi_guru_id");
            setIsAlreadyAbsen(false);
          }
        }
      } catch (err) {
        console.error(err);
        if (isMounted) setIsAlreadyAbsen(false);
      }
    }
    
    if (typeof window !== "undefined") {
      getStatusOperasionalHariIni().then((res) => {
        if (isMounted) setStatusOperasional(res);
      }).catch(() => {});

      checkStatus();
      // Pre-warm rute presensi agar transisi saat memilih status instan
      router.prefetch("/guru/presensi/hadir");
      router.prefetch("/guru/presensi/sakit");
      router.prefetch("/guru/presensi/izin");
      router.prefetch("/guru/presensi/dinas");
      // Bersihkan sisa draft foto/koordinat saat guru membuka menu pilih status
      sessionStorage.removeItem("absensi_captured_photo");
      sessionStorage.removeItem("absensi_photo_status");
      sessionStorage.removeItem("absensi_lat");
      sessionStorage.removeItem("absensi_lng");
    }
    
    return () => { isMounted = false; };
  }, [user, router]);

  const handleSelect = (statusId: string) => {
    // Bersihkan draft sebelumnya sebelum masuk ke alur status baru
    sessionStorage.removeItem("absensi_captured_photo");
    sessionStorage.removeItem("absensi_photo_status");
    sessionStorage.removeItem("absensi_lat");
    sessionStorage.removeItem("absensi_lng");
    router.push(`/guru/presensi/${statusId}`);
  };

  const isHolidayPause = Boolean(statusOperasional && !statusOperasional.isOperasional);

  if (isHolidayPause && statusOperasional) {
    return (
      <LiburPauseScreen
        pageTitle="Absensi Kehadiran"
        subtitle={statusOperasional.judul}
        judul={statusOperasional.judul}
        deskripsi={statusOperasional.deskripsi}
        periode={statusOperasional.periode}
        keterangan={statusOperasional.keterangan}
        backHref="/guru"
      />
    );
  }

  if (isAlreadyAbsen === null) {
    return (
      <div className="flex flex-col min-h-full bg-[#EEF2F7] px-6 pt-3 pb-20 animate-page-enter">
        <PageHeader
          backHref="/guru"
          title="Absensi Kehadiran"
          subtitle="Memeriksa status absensi..."
        />
        <div className="w-full bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col items-center justify-center p-12 text-center mt-4">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-3" />
          <p className="text-xs text-slate-400 font-medium">Memeriksa data kehadiran hari ini...</p>
        </div>
      </div>
    );
  }

  // Tampilan jika user sudah absen hari ini
  if (isAlreadyAbsen) {
    const isTidakHadir = (absenData.status || "").toLowerCase() === "tidak_hadir";
    const normalizedStatus = (absenData.status || "").toLowerCase();
    const currentStatus = STATUS_LABELS[normalizedStatus] ?? {
      label: isTidakHadir ? "Tidak Hadir" : "Hadir",
      color: isTidakHadir ? "text-amber-600" : "text-[#16a34a]",
    };
    const nip = user?.nip ?? "-";
    const nama = user?.nama ?? "-";

    // ── Khusus Status "Tidak Hadir" (Pasca Cut-off / Alpa) ──
    if (isTidakHadir) {
      return (
        <div className="flex flex-col min-h-screen bg-[#EEF2F7] px-6 pt-4 pb-20 animate-page-enter">
          <div className="max-w-md w-full mx-auto">
            <PageHeader
              backHref="/guru"
              title="Absensi Kehadiran"
              subtitle="Status absensi kehadiran untuk hari ini."
            />

            {/* Card Tampilan Tidak Hadir */}
            <div className="w-full bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col items-center justify-center p-8 text-center mt-2">
              <div className="w-14 h-14 bg-[#f59e0b] rounded-full flex items-center justify-center text-white mb-5 shadow-md shadow-amber-200">
                <span className="font-bold text-2xl leading-none">!</span>
              </div>

              <h2 className="text-[20px] font-bold text-slate-900 leading-tight mb-2">
                Batas Waktu Absensi Berakhir
              </h2>

              <p className="text-sm font-semibold text-amber-600 mb-6">
                Tidak Hadir
              </p>

              <div className="w-full border-b border-slate-100 mb-6" />

              <p className="text-xs text-slate-500 leading-relaxed mb-6">
                Waktu absensi kehadiran untuk hari ini telah ditutup. Anda tercatat dengan status <strong>Tidak Hadir</strong>.
              </p>

              <div className="flex flex-col gap-4 text-center w-full">
                <div>
                  <p className="text-xs text-slate-400 font-medium">Tanggal</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">
                    {absenData.date || formatTanggalLengkap(new Date())}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium">Nama</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">{nama}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 font-medium">NIP/NUPTK</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">{nip}</p>
                </div>
              </div>
            </div>

            {/* Tombol Kembali ke Dashboard tepat di bawah card */}
            <div className="w-full mt-4">
              <Button variant="outline" onClick={() => router.push("/guru")}>
                Kembali ke Dashboard
              </Button>
            </div>
          </div>
        </div>
      );
    }

    // ── Tampilan Hadir / Izin / Sakit / Dinas (Sudah Absen Sukses) ──
    return (
      <div className="flex flex-col min-h-screen bg-[#EEF2F7] px-6 pt-4 pb-20 animate-page-enter">
        <div className="max-w-md w-full mx-auto">
          <PageHeader
            backHref="/guru"
            title="Absensi Hari Ini"
            subtitle="Status absensi kehadiran sudah tercatat."
          />

          {/* Card Tampilan Sudah Absen */}
          <div className="w-full bg-white border border-slate-100 rounded-[28px] shadow-sm flex flex-col items-center justify-center p-8 text-center mt-2">
            <div className="w-14 h-14 bg-[#16a34a] rounded-full flex items-center justify-center text-white mb-5 shadow-md shadow-green-200">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 13L9 17L19 7"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <h2 className="text-[20px] font-bold text-slate-900 leading-tight mb-2">
              Anda sudah absen hari ini
            </h2>

            <p className={`text-sm font-semibold ${currentStatus.color} mb-6`}>
              {currentStatus.label}
            </p>

            <div className="w-full border-b border-slate-100 mb-6" />

            <div className="flex flex-col gap-4 text-center w-full">
              <div>
                <p className="text-xs text-slate-400 font-medium">Tanggal dan Waktu Absensi</p>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {absenData.date} • {absenData.time}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">Nama</p>
                <p className="text-sm font-bold text-slate-900 mt-1">{nama}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 font-medium">NIP/NUPTK</p>
                <p className="text-sm font-bold text-slate-900 mt-1">{nip}</p>
              </div>
            </div>
          </div>

          {/* Tombol Selesai tepat di bawah card */}
          <div className="w-full mt-4">
            <Button onClick={() => router.push("/guru")}>
              Selesai
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Tampilan pilihan status (jika belum absen)
  return (
    <div className="flex flex-col min-h-full bg-[#EEF2F7] px-6 pt-3 pb-14 animate-page-enter">
      <PageHeader
        backHref="/guru"
        title="Pilih Status Kehadiran"
        subtitle="Pilih kondisi kehadiran anda hari ini."
      />

      {/* Status Cards */}
      <div className="flex flex-col gap-4">
        {statusOptions.map((option) => (
          <button
            key={option.id}
            onClick={() => handleSelect(option.id)}
            className="w-full flex items-center gap-4 bg-white rounded-2xl px-4 py-4 shadow-sm border border-slate-100 active:scale-[0.98] transition-all duration-150 hover:shadow-md text-left touch-manipulation cursor-pointer"
          >
            <div
              className={`w-12 h-12 rounded-2xl ${option.bgColor} flex items-center justify-center flex-shrink-0`}
            >
              {option.icon}
            </div>

            <div>
              <p className="text-base font-bold text-slate-900">{option.label}</p>
              <p className="text-sm text-slate-500 mt-0.5">{option.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
