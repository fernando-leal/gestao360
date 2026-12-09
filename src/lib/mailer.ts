type MailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

/**
 * Envio de e-mail transacional.
 * Sem SMTP configurado, o conteúdo é registrado no log do servidor (somente desenvolvimento).
 */
export async function enviarEmail(input: MailInput): Promise<{ enviado: boolean; motivo?: string }> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[email:dev] Para: ${input.to} | Assunto: ${input.subject}`);
      console.info(input.text ?? input.html);
      return { enviado: false, motivo: "SMTP não configurado (ambiente de desenvolvimento)." };
    }
    return { enviado: false, motivo: "SMTP não configurado." };
  }
  try {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM ?? "Gestão360 <nao-responda@gestao360.local>",
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return { enviado: true };
  } catch (error) {
    console.error("[email] Falha no envio:", error);
    return { enviado: false, motivo: "Falha ao enviar e-mail." };
  }
}

export function templateEmail(titulo: string, paragrafo: string, link: string, acao: string) {
  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#f8fafc;padding:32px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px">
      <p style="font-size:13px;font-weight:700;color:#2563eb;margin:0 0 24px">Gestão360</p>
      <h1 style="font-size:20px;color:#0f172a;margin:0 0 12px">${titulo}</h1>
      <p style="font-size:14px;line-height:1.6;color:#475569;margin:0 0 24px">${paragrafo}</p>
      <a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:8px">${acao}</a>
      <p style="font-size:12px;color:#94a3b8;margin:24px 0 0">Se o botão não funcionar, copie o endereço: ${link}</p>
      <p style="font-size:12px;color:#94a3b8;margin:12px 0 0">Este link é de uso único e possui prazo de validade.</p>
    </div>
  </div>`;
}
