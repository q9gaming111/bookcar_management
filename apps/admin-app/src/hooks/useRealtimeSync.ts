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
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    const unsub = repo.subscribe(
      (event) => {
        if (event.type === "ride:changed") {
          void queryClient.invalidateQueries({ queryKey: ["rides"] });
          void queryClient.invalidateQueries({ queryKey: ["ride-detail"] });
          void queryClient.invalidateQueries({ queryKey: ["drivers"] });

          if (event.action === "CLAIMED") {
            toast.success(
              "Tài xế vừa nhận cuốc từ sàn chung",
              event.code ? `Mã cuốc ${event.code}` : undefined
            );
          } else if (event.action === "RELEASED" && event.status === "OPEN") {
            toast.warning(
              "Có cuốc vừa được nhả về sàn chung",
              event.code ? `Mã cuốc ${event.code}` : undefined
            );
          } else if (
            event.action === "STATUS_CHANGED" &&
            event.status === "COMPLETED"
          ) {
            toast.success(
              "Tài xế vừa hoàn thành chuyến",
              event.code ? `Mã cuốc ${event.code}` : undefined
            );
          }
        }
        if (event.type === "driver:changed") {
          void queryClient.invalidateQueries({ queryKey: ["drivers"] });
        }
        if (event.type === "route:changed") {
          void queryClient.invalidateQueries({ queryKey: ["routes"] });
        }
      },
      (conn) => setStatus(conn)
    );

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ queryKey: ["rides"] });
        void queryClient.invalidateQueries({ queryKey: ["drivers"] });
      }
    }, 15000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, [user, queryClient, toast]);

  return status;
}
