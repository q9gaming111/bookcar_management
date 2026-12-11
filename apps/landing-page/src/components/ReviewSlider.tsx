import { Quote, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface ReviewItem {
  service: string;
  context: string;
  quote: string;
}

const reviews: ReviewItem[] = [
  {
    service: "Lái hộ sau tiệc",
    context: "Anh Minh Hoàng · Quận 1, TP.HCM",
    quote:
      "Tan tiệc ở Quận 1, tôi gọi Xeho247, chừng 15 phút là tài xế tới. Bạn ấy kiểm tra xe cùng tôi, chụp đủ bốn góc rồi mới nhận lái. Cả tôi lẫn xe đều về tới nhà an toàn."
  },
  {
    service: "Lái hộ nội thành",
    context: "Chị Thảo Vy · TP. Thủ Đức",
    quote:
      "Tôi đặt tài xế lái xe của mình đi gặp đối tác. Bên Xeho247 báo giá rõ ràng trước chuyến đi. Tài xế đến đúng giờ, nói chuyện lịch sự và rành đường TP.HCM nên tôi đến kịp buổi họp."
  },
  {
    service: "Lái hộ đi tỉnh",
    context: "Anh Quốc Bảo · Bình Thạnh, TP.HCM",
    quote:
      "Cuối tuần tôi có chuyến công tác ở Đồng Nai nên thuê tài xế lái hộ. Anh ấy lái xe số tự động rất thạo, đi êm cả chặng. Lúc trả xe, hai bên kiểm tra lại và ký biên bản bàn giao rõ ràng."
  }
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

  const hasReviews = reviews.length > 0;
  const isStatic = reducedMotion || reviews.length <= visibleCards;
  const playing = !isStatic && visible && !pointerInside && !focusInside;
  const cards = isStatic
    ? reviews
    : offsets.slice(0, visibleCards + 1).map(
        (offset) =>
          reviews[(slide.index + offset + reviews.length) % reviews.length]
      );

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;

    const tablet = window.matchMedia("(max-width: 58rem)");
    const phone = window.matchMedia("(max-width: 40rem)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreferences = () => {
      setVisibleCards(phone.matches ? 1 : tablet.matches ? 2 : 3);
      setReducedMotion(motion.matches);
      setSlide((current) =>
        current.started ? { ...current, started: false } : current
      );
    };
    const queries = [tablet, phone, motion];
    syncPreferences();
    queries.forEach((query) => query.addEventListener("change", syncPreferences));

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio >= 0.5),
      { threshold: 0.5 }
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      queries.forEach((query) =>
        query.removeEventListener("change", syncPreferences)
      );
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setSlide(({ index }) => ({
        index: (index + 1) % reviews.length,
        started: true
      }));
    }, rotationInterval);
    return () => window.clearInterval(timer);
  }, [playing, visibleCards]);

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="section reviews">
      <div className="container-shell">
        <div className="section-heading" data-reveal="from-start">
          <p className="section-label">
            <span /> Đánh giá
          </p>
          <h2 id="reviews-title">Khách hàng nói gì về Xeho247?</h2>
        </div>
        {hasReviews ? (
          <div
            className="reviews-viewport"
            data-reveal="lift"
            ref={viewport}
            role="group"
            aria-label="Nội dung đánh giá"
            tabIndex={isStatic ? undefined : 0}
            onMouseEnter={() => setPointerInside(true)}
            onMouseLeave={() => setPointerInside(false)}
            onFocus={() => setFocusInside(true)}
            onBlur={() => setFocusInside(false)}
          >
            <ul
              key={isStatic ? "static" : slide.index}
              className={`reviews-track ${isStatic ? "reviews-static" : slide.started ? "slide-forward" : ""}`}
            >
              {cards.map((review, position) => (
                <li
                  className="review-card"
                  key={`${review.context}-${position}`}
                  aria-hidden={
                    !isStatic && position === 0 ? true : undefined
                  }
                  data-entering={
                    !isStatic && position === visibleCards ? "" : undefined
                  }
                >
                  <figure>
                    <div className="review-rating">
                      <span
                        className="review-stars"
                        role="img"
                        aria-label="5 trên 5 sao"
                      >
                        {Array.from({ length: 5 }, (_, star) => (
                          <Star
                            key={star}
                            size={16}
                            fill="currentColor"
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                      <Quote size={26} aria-hidden="true" />
                    </div>
                    <blockquote>
                      <p>“{review.quote}”</p>
                    </blockquote>
                    <figcaption>
                      <strong>{review.context}</strong>
                      <span>{review.service}</span>
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="reviews-note">Chưa có đánh giá nào được hiển thị.</p>
        )}
      </div>
    </section>
  );
}
