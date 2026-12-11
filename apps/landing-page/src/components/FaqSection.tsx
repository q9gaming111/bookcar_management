import { ChevronDown } from "lucide-react";
import { faqItems } from "../data/faq";

export function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="section faq-section">
      <div className="container-shell faq-shell">
        <div className="section-heading" data-reveal="from-start">
          <p className="section-label">
            <span aria-hidden="true" /> Câu hỏi thường gặp
          </p>
          <h2 id="faq-title">Giải đáp về dịch vụ lái xe hộ Xeho247</h2>
          <p className="section-subtitle">
            Những thông tin khách hàng thường quan tâm trước khi đặt tài xế lái xe hộ tại TP.HCM và đi tỉnh.
          </p>
        </div>

        <div className="faq-list" data-reveal="rise">
          {faqItems.map((item, index) => (
            <details className="faq-item" key={item.id} open={index === 0}>
              <summary className="faq-question">
                <span>{item.question}</span>
                <ChevronDown size={20} className="faq-chevron" aria-hidden="true" />
              </summary>
              <p className="faq-answer">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
