import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimeConnectionStatus } from "@bookcar/shared";
import { useToast } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

export function useRealtimeSync(): RealtimeConnectionStatus {
  const [status, setStatus] = useState<RealtimeConnectionStatus>("connecting");
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user, refreshProfile } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;

    const unsub = repo.subscribe(
      (event) => {
        if (event.type === "ride:changed") {
          void queryClient.invalidateQueries({ queryKey: ["rides"] });
          void queryClient.invalidateQueries({ queryKey: ["ride-detail"] });

          if (event.action === "CREATED" && event.status === "OPEN") {
            toast.info(
              "Có cuốc mới trên Sàn cuốc!",
              event.code
                ? `Mã ${event.code} vừa được điều phối đẩy lên.`
                : "Mở tab Sàn cuốc để xem và nhận ngay."
            );
          } else if (
            (event.action === "CREATED" || event.action === "ASSIGNED") &&
            event.driverId === userId
          ) {
            toast.info(
              "Bạn vừa được gán cuốc mới!",
              event.code ? `Mã cuốc ${event.code}` : "Kiểm tra tab Cuốc của tôi."
            );
          }
        }
        if (event.type === "driver:changed") {
          void refreshProfile();
        }
      },
      (connStatus) => setStatus(connStatus)
    );

    // Gentle visibility-aware fallback refresh for mobile 4G networks
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ queryKey: ["rides"] });
        void refreshProfile();
      }
    }, 15000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, [userId, queryClient, toast, refreshProfile]);

  return status;
}
