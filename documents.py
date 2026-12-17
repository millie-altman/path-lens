"""Local text extraction and single-column Word export. No network dependencies."""
import io
import sys
import zipfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W = "{" + WORD + "}"


def extract(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        part = archive.getinfo("word/document.xml")
        if part.file_size > 8_000_000:
            raise ValueError("Document too large")
        xml = archive.read(part)
    if b"<!DOCTYPE" in xml.upper() or b"\0" in xml:
        raise ValueError("Unsupported XML")
    root = ET.fromstring(xml)
    result = []
    for para in root.iter(W + "p"):
        pieces = []
        for element in para.iter():
            if element.tag == W + "t":
                pieces.append(element.text or "")
            elif element.tag == W + "tab":
                pieces.append(" ")
            elif element.tag in (W + "br", W + "cr"):
                pieces.append("\n")
        marker = "- " if para.find(W + "pPr/" + W + "numPr") is not None else ""
        result.append(marker + "".join(pieces))
    return "\n".join(result)


def export(text):
    paragraphs = []
    for index, raw in enumerate(text.splitlines()):
        line = raw.strip()
        if not line:
            continue
        heading = line in ("PROFESSIONAL SUMMARY", "SKILLS", "PROFESSIONAL EXPERIENCE",
                           "EDUCATION", "CERTIFICATIONS", "PROJECTS", "ADDITIONAL INFORMATION")
        size = 34 if index == 0 else 24 if heading else 22
        bold = "<w:b/>" if heading or index == 0 else ""
        keep = "<w:keepNext/>" if heading else ""
        before = 180 if heading else 0
        paragraphs.append(
            f'<w:p><w:pPr>{keep}<w:spacing w:before="{before}" w:after="75"/></w:pPr>'
            f'<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>{bold}'
            f'<w:sz w:val="{size}"/></w:rPr><w:t>{escape(line)}</w:t></w:r></w:p>')
    document = (f'<w:document xmlns:w="{WORD}"><w:body>' + "".join(paragraphs) +
                '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>'
                '<w:pgMar w:top="900" w:bottom="900" w:left="1000" w:right="1000" '
                'w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>')
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        archive.writestr("_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        archive.writestr("word/document.xml", document)
    return output.getvalue()


if __name__ == "__main__":
    data = sys.stdin.buffer.read()
    sys.stdout.buffer.write(export(data.decode("utf-8")) if sys.argv[1] == "export"
                            else extract(data).encode("utf-8"))
