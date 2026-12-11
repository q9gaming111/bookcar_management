export interface ServiceAreaGroup {
  title: string;
  eta: string;
  description: string;
  places: readonly string[];
}

export const serviceAreaGroups: readonly ServiceAreaGroup[] = [
  {
    title: "Nội thành TP.HCM",
    eta: "Có mặt 15–20 phút",
    description:
      "Điều phối nhanh tại các khu vực trung tâm, nhà hàng, trung tâm hội nghị, khách sạn và sân bay.",
    places: [
      "Quận 1, Quận 3, Quận 4, Quận 5",
      "Quận 7, Quận 10, Quận 11",
      "Bình Thạnh, Phú Nhuận, Tân Bình, Gò Vấp",
      "Sân bay Tân Sơn Nhất & các tuyến cửa ngõ"
    ]
  },
  {
    title: "TP. Thủ Đức & Ngoại thành",
    eta: "Phục vụ 24/7",
    description:
      "Hỗ trợ đón tận nơi tại các khu đô thị, khu công nghệ cao, sân golf và khu vực ven đô.",
    places: [
      "TP. Thủ Đức (Thảo Điền, An Phú, Quận 2 & Quận 9 cũ)",
      "Quận 6, Quận 8, Quận 12, Bình Tân, Tân Phú",
      "Bình Chánh, Nhà Bè, Hóc Môn, Củ Chi"
    ]
  },
  {
    title: "Các tỉnh lân cận & Liên tỉnh",
    eta: "Nhận chuyến theo lịch & đột xuất",
    description:
      "Tài xế đường dài kinh nghiệm cho chuyến công tác, về quê, du lịch gia đình và giao nhận xe tận nơi.",
    places: [
      "Bình Dương (Thuận An, Dĩ An, Thủ Dầu Một)",
      "Đồng Nai (Biên Hòa, Long Thành, Nhơn Trạch)",
      "Long An, Tây Ninh, Bà Rịa – Vũng Tàu",
      "Các tuyến đi tỉnh theo yêu cầu từ TP.HCM"
    ]
  }
];

export const schemaAreaServedNames: readonly string[] = [
  "Thành phố Hồ Chí Minh",
  "Thành phố Thủ Đức",
  "Bình Dương",
  "Đồng Nai",
  "Long An",
  "Tây Ninh",
  "Bà Rịa - Vũng Tàu"
];
