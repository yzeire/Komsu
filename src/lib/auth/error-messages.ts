/**
 * Supabase Auth İngilizce hata kodlarını ve mesajlarını
 * kullanıcı dostu ve güvenli Türkçe UX mesajlarına dönüştürür.
 */
export function translateAuthErrorTr(error: {
  message?: string;
  code?: string;
}): string {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "invalid_credentials" ||
    msg.includes("invalid login credentials")
  ) {
    return "E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edip tekrar deneyin.";
  }

  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "E-posta adresiniz henüz doğrulanmamış. Lütfen gelen kutunuzdaki doğrulama bağlantısına tıklayın.";
  }

  if (
    code === "user_already_exists" ||
    msg.includes("user already registered") ||
    msg.includes("already been registered")
  ) {
    return "Bu e-posta adresiyle kayıtlı bir komşu hesabı zaten bulunuyor. Giriş yapmayı deneyebilirsiniz.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    msg.includes("rate limit") ||
    msg.includes("only request this after")
  ) {
    return "Güvenlik nedeniyle çok sık istek gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin.";
  }

  if (code === "weak_password" || msg.includes("password should be")) {
    return "Seçtiğiniz şifre güvenlik kriterlerini karşılamıyor. En az 8 karakter, bir harf ve bir rakam kullanın.";
  }

  if (
    code === "otp_expired" ||
    msg.includes("token has expired") ||
    msg.includes("email link is invalid or has expired")
  ) {
    return "Doğrulama bağlantısının süresi dolmuş veya daha önce kullanılmış. Yeni bir doğrulama e-postası isteyebilirsiniz.";
  }

  return "Kimlik doğrulama işlemi sırasında beklenmeyen bir sorun oluştu. Lütfen tekrar deneyin.";
}
