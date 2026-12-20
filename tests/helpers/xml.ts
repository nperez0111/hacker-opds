export function parseXml(xml: string, label = "XML"): unknown {
  try {
    return Bun.XML.parse(xml);
  } catch (cause) {
    throw new Error(`${label} is not well-formed: ${String(cause)}\n${xml.slice(0, 400)}`, {
      cause,
    });
  }
}
