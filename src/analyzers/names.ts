const ALLOWED_SHORT = /^(id|db|fs|io|ip|os|ui|ns|ok|el|fn|cb|to|dx|dy|dt|px|py|kb|mb|gb|x|y|z|i|j|k|n|t)$/i;
const ALLOWED_NUMERIC = /^(utf8|md5|sha1|sha256|sha512|base64|http2|ipv4|ipv6|oauth2|s3|ec2|p2p|i18n|l10n|a11y|d3|h1|h2|h3|h4|h5|h6)$/i;
const VAGUE = /^(data|datum|info|meta|temp|tmp|val|value|obj|object|arr|array|str|string|num|number|foo|bar|baz|qux|thing|things|stuff|res|result|ret|retval|item|items|list|map|dict|elem|element|node|flag|aux|misc|handler|helper|util|utils|func|fn|cb|param|params|args|opts|options|payload|body|input|output)\d+$/i;

/** Is the name unclear? (e.g. x, data1, tmp2). For local variables. */
export function isUnclearName(name: string): boolean {
  if (name.startsWith("_")) return false;
  if (ALLOWED_NUMERIC.test(name)) return false;
  if (name.length <= 2) return !ALLOWED_SHORT.test(name);
  if (VAGUE.test(name)) return true;
  if (/^[a-z]{1,4}\d+$/i.test(name)) return true;
  return false;
}

/**
 * Lighter variant for parameters and callback arguments: ignores conventional
 * short names (x, e, cb…) and only reports explicitly vague names like data1, tmp2.
 */
export function isVagueName(name: string): boolean {
  if (name.startsWith("_")) return false;
  if (ALLOWED_NUMERIC.test(name)) return false;
  if (VAGUE.test(name)) return true;
  if (/^[a-z]{1,4}\d+$/i.test(name)) return true;
  return false;
}
