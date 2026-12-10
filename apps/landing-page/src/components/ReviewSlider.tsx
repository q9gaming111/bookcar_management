import { Quote, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const reviews = [
  { service: "Lái hộ sau tiệc", context: "Về nhà sau buổi tiệc", quote: "Tiệc kết thúc khá muộn. Mình nhắn điểm đón qua Zalo, tài xế đến lái xe đưa hai vợ chồng về tận nhà." },
  { service: "Lái hộ nội thành", context: "Đưa đón sân bay", quote: "Cả nhà đi sân bay với nhiều hành lý nên muốn dùng xe quen. Tài xế đến đúng giờ hẹn và giúp xếp đồ lên xe." },
  { service: "Lái hộ đi tỉnh", context: "Du lịch cùng gia đình", quote: "Đi Vũng Tàu bằng xe nhà, mình tranh thủ nghỉ trên đường. Tài xế chạy đều, cả nhà thoải mái và có thể dừng nghỉ khi cần." },
  { service: "Giao nhận xe hộ", context: "Đưa xe đi bảo dưỡng", quote: "Mình bận họp nên nhờ đưa xe vào gara. Lúc nhận và trả xe đều có ảnh, mình theo dõi được tình trạng xe ngay trên điện thoại." },
  { service: "Lái hộ sau tiệc", context: "Về nhà bằng xe số sàn", quote: "Mình báo trước là xe số sàn. Tài xế tới lái rất mượt và cùng mình kiểm tra ngoại thất trước khi đi." },
  { service: "Lái hộ đi tỉnh", context: "Chuyến công tác liên tỉnh", quote: "Xeho247 chốt giá trước khi đi. Trên đường mình có thời gian chuẩn bị cho cuộc họp, lúc về vẫn đúng như lịch đã hẹn." },
];

const rotationInterval = 4000;
const offsets = [-1, 0, 1, 2];

export function ReviewSlider() {
  const viewport = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState({ index: 0, started: false });
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visibleCards, setVisibleCards] = useState(3);

  const playing = visible && !reducedMotion && !pointerInside && !focusInside;
  const cards = reducedMotion
    ? reviews
    : offsets.map((offset) => reviews[(slide.index + offset + reviews.length) % reviews.length]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;

    const tablet = window.matchMedia("(max-width: 58rem)");
    const phone = window.matchMedia("(max-width: 40rem)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreferences = () => {
      setVisibleCards(phone.matches ? 1 : tablet.matches ? 2 : 3);
      setReducedMotion(motion.matches);
    };
    const queries = [tablet, phone, motion];
    syncPreferences();
    queries.forEach((query) => query.addEventListener("change", syncPreferences));

    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.5), { threshold: 0.5 });
    observer.observe(element);

    return () => {
      observer.disconnect();
      queries.forEach((query) => query.removeEventListener("change", syncPreferences));
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setSlide(({ index }) => ({ index: (index + 1) % reviews.length, started: true }));
    }, rotationInterval);
    return () => window.clearInterval(timer);
  }, [playing]);

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="section reviews">
      <div className="container-shell">
        <div className="section-heading" data-reveal="from-start">
          <p className="section-label"><span /> Đánh giá</p>
          <h2 id="reviews-title">Khách hàng nói gì về Xeho247?</h2>
          <p className="reviews-note">Các đánh giá dưới đây là nội dung minh họa.</p>
        </div>
        <div
          className="reviews-viewport"
          data-reveal="lift"
          ref={viewport}
          role="group"
          aria-label="Nội dung đánh giá"
          tabIndex={reducedMotion ? undefined : 0}
          onMouseEnter={() => setPointerInside(true)}
          onMouseLeave={() => setPointerInside(false)}
          onFocus={() => setFocusInside(true)}
          onBlur={() => setFocusInside(false)}
        >
          <ul key={slide.index} className={`reviews-track ${reducedMotion ? "reviews-static" : slide.started ? "slide-forward" : ""}`}>
            {cards.map((review, position) => (
              <li
                className="review-card"
                key={review.context}
                aria-hidden={!reducedMotion && (position === 0 || position > visibleCards)}
                data-entering={!reducedMotion && position === visibleCards ? "" : undefined}
              >
                <figure>
                  <div className="review-rating">
                    <span className="review-stars" role="img" aria-label="5 trên 5 sao">
                      {Array.from({ length: 5 }, (_, star) => <Star key={star} size={16} fill="currentColor" aria-hidden="true" />)}
                    </span>
                    <Quote size={26} aria-hidden="true" />
                  </div>
                  <blockquote><p>“{review.quote}”</p></blockquote>
                  <figcaption><strong>{review.context}</strong><span>{review.service}</span></figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
