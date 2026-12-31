const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif|bmp)$/i;

export function isImagePath(path: string): boolean {
  if (path.length === 0 || path.endsWith("/") || path.startsWith("__MACOSX/")) return false;
  const baseName = path.slice(path.lastIndexOf("/") + 1);
  if (baseName.startsWith(".")) return false;
  return IMAGE_EXTENSION.test(baseName);
}

function isDigit(character: string): boolean {
  return character >= "0" && character <= "9";
}

function compareDigitRuns(left: string, right: string): number {
  const normalizedLeft = left.replace(/^0+/, "") || "0";
  const normalizedRight = right.replace(/^0+/, "") || "0";
  if (normalizedLeft.length !== normalizedRight.length) {
    return normalizedLeft.length < normalizedRight.length ? -1 : 1;
  }
  if (normalizedLeft === normalizedRight) return 0;
  return normalizedLeft < normalizedRight ? -1 : 1;
}

export function naturalCompare(a: string, b: string): number {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  let i = 0;
  let j = 0;

  while (i < left.length && j < right.length) {
    const leftChar = left.charAt(i);
    const rightChar = right.charAt(j);
    const leftDigit = isDigit(leftChar);
    const rightDigit = isDigit(rightChar);

    if (leftDigit && rightDigit) {
      let leftEnd = i;
      while (leftEnd < left.length && isDigit(left.charAt(leftEnd))) leftEnd += 1;
      let rightEnd = j;
      while (rightEnd < right.length && isDigit(right.charAt(rightEnd))) rightEnd += 1;
      const runOrder = compareDigitRuns(left.slice(i, leftEnd), right.slice(j, rightEnd));
      if (runOrder !== 0) return runOrder;
      i = leftEnd;
      j = rightEnd;
      continue;
    }

    if (leftDigit !== rightDigit) return leftDigit ? -1 : 1;

    let leftEnd = i;
    while (leftEnd < left.length && !isDigit(left.charAt(leftEnd))) leftEnd += 1;
    let rightEnd = j;
    while (rightEnd < right.length && !isDigit(right.charAt(rightEnd))) rightEnd += 1;
    const leftRun = left.slice(i, leftEnd);
    const rightRun = right.slice(j, rightEnd);
    if (leftRun !== rightRun) return leftRun < rightRun ? -1 : 1;
    i = leftEnd;
    j = rightEnd;
  }

  if (i < left.length) return 1;
  if (j < right.length) return -1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function mimeTypeFor(name: string): string {
  const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  switch (extension) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "avif":
      return "image/avif";
    case "bmp":
      return "image/bmp";
    default:
      return "application/octet-stream";
  }
}
