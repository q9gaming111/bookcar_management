export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const faqItems: readonly FaqItem[] = [
  {
    id: "pricing",
    question: "Giá thuê tài xế lái xe hộ toàn quốc được tính như thế nào?",
    answer:
      "Chi phí được tính dựa trên quãng đường di chuyển, khung giờ đón và loại chuyến đi (nội thành, sau tiệc hoặc đi tỉnh). Xeho247 luôn báo giá trọn gói rõ ràng qua Zalo hoặc hotline trước khi điều phối tài xế, cam kết không phát sinh phụ phí ẩn."
  },
  {
    id: "arrival-time",
    question: "Sau khi đặt tài xế lái xe hộ, bao lâu thì có mặt?",
    answer:
      "Tại khu vực trung tâm các thành phố lớn (TP.HCM, Hà Nội, Đà Nẵng, Hải Phòng, Cần Thơ...), tài xế Xeho247 thường có mặt trong khoảng 15–20 phút sau khi xác nhận chuyến. Với khu vực ngoại thành hoặc tỉnh, huyện xa trung tâm, tổng đài sẽ thông báo chính xác thời gian đón ngay khi tiếp nhận yêu cầu."
  },
  {
    id: "vehicle-types",
    question: "Tài xế Xeho247 có lái được xe số tự động (AT), số sàn (MT) và xe 7–16 chỗ không?",
    answer:
      "Có. Đội ngũ tài xế của Xeho247 được xác minh giấy phép lái xe hạng B1, B2, C và D. Điều phối viên luôn phân công tài xế có hạng bằng tương thích và kinh nghiệm thực tế với đúng dòng xe của bạn, từ sedan 4–5 chỗ, SUV/bán tải 7 chỗ đến xe 16 chỗ, cả số tự động (AT) lẫn số sàn (MT)."
  },
  {
    id: "handover-safety",
    question: "Quy trình kiểm tra và bàn giao xe diễn ra như thế nào?",
    answer:
      "Trước khi khởi hành, tài xế cùng khách hàng kiểm tra ngoại thất, ghi nhận tình trạng xe và chụp ảnh đủ 4 góc xe. Khi về tới điểm đến, tài xế đối chiếu lại tình trạng xe cùng khách và bàn giao chìa khóa trực tiếp."
  },
  {
    id: "coverage-areas",
    question: "Xeho247 phục vụ dịch vụ lái xe hộ ở những khu vực nào?",
    answer:
      "Xeho247 phục vụ dịch vụ lái xe hộ 24/7 trên toàn quốc (Bắc – Trung – Nam), hỗ trợ đón tận nơi tại các đô thị lớn như TP.HCM, Hà Nội, Đà Nẵng, Hải Phòng, Cần Thơ, Bình Dương, Đồng Nai, các sân bay trọng điểm (Tân Sơn Nhất, Nội Bài, Đà Nẵng...) và nhận chuyến liên tỉnh theo yêu cầu."
  },
  {
    id: "advance-booking",
    question: "Tôi có thể đặt trước tài xế đi công tác, đi tỉnh hoặc đưa đón sân bay không?",
    answer:
      "Hoàn toàn được. Bạn chỉ cần gửi trước lịch trình, thời gian đón, điểm đến và loại hộp số xe (AT/MT) qua form đặt xe trên website, Zalo hoặc gọi trực tiếp hotline 24/7 để Xeho247 giữ lịch và sắp xếp tài xế đến đúng giờ."
  }
];
