import type { Snapshot } from "./report";
export function download(
  filename: string,
  content: string | Blob,
  type: string,
) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    typeof content === "string"
      ? new Blob([content], { type: type + ";charset=utf-8" })
      : content,
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const xml = (text: string) =>
  text
    .replace(
      /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,
      "�",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const paragraph = (s: string, size = 22, bold = false, keep = false) =>
  "<w:p><w:pPr>" +
  (keep ? "<w:keepNext/>" : "") +
  '<w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>' +
  (bold ? '<w:b/><w:color w:val="19564C"/>' : "") +
  '<w:sz w:val="' +
  size +
  '"/></w:rPr><w:t xml:space="preserve">' +
  xml(s).replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">') +
  "</w:t></w:r></w:p>";
function table(headers: string[], rows: string[][]) {
  const widths = [1600, 2450, 1600, 1900, 1800];
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="9350" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
    widths.map((width) => '<w:gridCol w:w="' + width + '"/>').join("") +
    "</w:tblGrid>" +
    [headers, ...rows]
      .map(
        (row, i) =>
          "<w:tr>" +
          (i ? "" : "<w:trPr><w:tblHeader/></w:trPr>") +
          row
            .map(
              (v, j) =>
                '<w:tc><w:tcPr><w:tcW w:w="' +
                widths[j] +
                '" w:type="dxa"/><w:shd w:fill="' +
                (!i ? "D8E9DF" : i % 2 ? "F4F2EC" : "FFFFFF") +
                '"/></w:tcPr>' +
                paragraph(v, 17, !i) +
                "</w:tc>",
            )
            .join("") +
          "</w:tr>",
      )
      .join("") +
    "</w:tbl>"
  );
}
export async function docx(s: Snapshot) {
  const { ZipWriter, BlobWriter, TextReader } =
    await import("@zip.js/zip.js/index-native.js");
  const zip = new ZipWriter(
    new BlobWriter(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    { level: 0, useWebWorkers: false },
  );
  const add = (path: string, text: string) =>
    zip.add(
      path,
      new TextReader(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + text,
      ),
    );
  await add(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  await add(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  const body =
    s.cover.map((v, i) => paragraph(v, i === 1 ? 48 : 22, i < 2)).join("") +
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
    s.sections
      .map(
        ({ heading, groups, columns }) =>
          paragraph(heading, 32, true, true) +
          (!groups.length
            ? paragraph("None included")
            : columns.length
              ? table(columns, groups)
              : groups
                  .map((group) =>
                    group
                      .map((v, i) =>
                        paragraph(v, 22, !i, !i && group.length > 1),
                      )
                      .join(""),
                  )
                  .join("")),
      )
      .join("");
  await add(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1250" w:left="1250" w:bottom="1250" w:right="1250" w:header="650" w:footer="650" w:gutter="0"/></w:sectPr></w:body></w:document>',
  );
  return zip.close();
}
