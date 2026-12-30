export function Brand({ loading }: { loading: "eager" | "lazy" }) {
  return (
    <a className="brand" href="#hero" aria-label="Xế Hộ 24/7 – Về đầu trang">
      <picture>
        <source srcSet="/images/logo-horizontal-light.webp" type="image/webp" />
        <img
          className="brand-logo"
          src="/images/logo-horizontal-light.png"
          width="164"
          height="73"
          alt="Logo Xế Hộ 24/7 TP. Hồ Chí Minh"
          loading={loading}
          decoding="async"
        />
      </picture>
    </a>
  );
}
