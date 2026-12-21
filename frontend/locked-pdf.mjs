// One synthetic PDF 1.7 extension level 3 fixture. All material is ephemeral.
// Verify the positive control independently with PDF.js before testing intake.
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export async function lockedPdf() {
  const password = randomBytes(16).toString("hex");
  const key = randomBytes(32);
  function encrypt(bytes, k, iv, pad = false) {
    const cipher = createCipheriv(iv ? "aes-256-cbc" : "aes-256-ecb", k, iv);
    cipher.setAutoPadding(pad);
    return Buffer.concat([cipher.update(bytes), cipher.final()]);
  }
  function entry(pass, suffix = Buffer.alloc(0)) {
    const v = randomBytes(8),
      s = randomBytes(8);
    const hash = (salt) =>
      createHash("sha256").update(pass).update(salt).update(suffix).digest();
    return [
      Buffer.concat([hash(v), v, s]),
      encrypt(key, hash(s), Buffer.alloc(16)),
    ];
  }
  const [u, ue] = entry(password);
  const [o, oe] = entry(randomBytes(20).toString("hex"), u);
  const perms = Buffer.concat([
    Buffer.from("fcffffffffffffff54616462", "hex"),
    randomBytes(4),
  ]);
  const hex = (b) => "<" + b.toString("hex") + ">";
  const iv = randomBytes(16);
  const content = Buffer.concat([
    iv,
    encrypt(
      Buffer.from("BT /F 12 Tf 30 60 Td (Campus catalogue) Tj ET"),
      key,
      iv,
      true,
    ),
  ]);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Extensions << /ADBE << /BaseVersion /1.7 /ExtensionLevel 3 >> >> >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      content.length +
      " >>\nstream\n" +
      content.toString("latin1") +
      "\nendstream",
    "<< /Filter /Standard /V 5 /R 5 /P -4 /Length 256 /CF << /StdCF << /CFM /AESV3 /Length 32 >> >> /StmF /StdCF /StrF /StdCF /U " +
      hex(u) +
      " /UE " +
      hex(ue) +
      " /O " +
      hex(o) +
      " /OE " +
      hex(oe) +
      " /Perms " +
      hex(encrypt(perms, key, null)) +
      " >>",
  ];
  let body = "%PDF-1.7\n%\xe2\xe3\xcf\xd3\n";
  let table = "xref\n0 7\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    table += String(body.length).padStart(10, "0") + " 00000 n \n";
    body += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  const id = hex(randomBytes(16));
  const file = Buffer.from(
    body +
      table +
      "trailer\n<< /Size 7 /Root 1 0 R /Encrypt 6 0 R /ID [" +
      id +
      id +
      "] >>\nstartxref\n" +
      body.length +
      "\n%%EOF\n",
    "latin1",
  );
  const task = getDocument({
    data: new Uint8Array(file),
    password,
    verbosity: 0,
  });
  try {
    const page = await (await task.promise).getPage(1);
    assert.equal(
      (await page.getTextContent()).items[0].str,
      "Campus catalogue",
    );
  } finally {
    await task.destroy();
  }
  return file;
}
