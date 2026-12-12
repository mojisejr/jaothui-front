import {
  createCanvas,
  loadImage,
  CanvasRenderingContext2D,
  registerFont,
} from "canvas";
import path from "path";
import { pedigreeRenderingConfig } from "./position-config/config";
import qrcode from "qrcode-generator";
import { getMetadataForRendering } from "../services/renderer.service";
import { parseThaiDate } from "../../helpers/parseThaiDate";
import { calculateXPositionOfName } from "./helpers/calculate-name-length";

// Use public folder - Vercel always includes public/ in deployment
const fontPath = path.join(process.cwd(), "public", "renderer", "font", "Kanit", "Kanit-Regular.ttf");
registerFont(fontPath, {
  family: "Kanit",
});

const renderText = (
  text: string,
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number = 15,
  color: string = "#000000",
  align: CanvasTextAlign = "center"
) => {
  ctx.font = `${size}px Kanit`;
  ctx.fillStyle = `${color}`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
};

// A temporary storage failure must never produce a signed, photo-less file.
async function loadCertificatePhoto(url: string | null) {
  if (!url) throw new Error("CERTIFICATE_PHOTO_INVALID");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(4500),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status < 500 && response.status !== 408 && response.status !== 429) break;
      } else {
        const image = await loadImage(Buffer.from(await response.arrayBuffer()));
        if (image.width > 0 && image.height > 0) return image;
      }
    } catch {
      // Network timeout or incomplete image. Retry the same published URL once.
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("CERTIFICATE_PHOTO_UNAVAILABLE");
}

export const renderPedigree = async (microchip: string, tokenId: string) => {
  try {
    const buffaloData = await getMetadataForRendering(microchip);
    if (!buffaloData?.certificate?.isActive) return null;

    const {
      noPos,
      qrPos,
      buffNamePos,
      microchipPos,
      bDayPos,
      bMonthPos,
      bYearPos,
      bornAtPos,
      colorPos,
      sexPos,
      namePos,
      dadPos,
      momPos,
      dGrandPaPos,
      dGrandMaPos,
      mGrandPaPos,
      mGrandMaPos,
      signatureImgPos,
      signatureNamePos,
      signatureJobPos,
      imageInfo,
    } = pedigreeRenderingConfig;

    // Use public folder - Vercel always includes public/ in deployment
    const framePath = path.join(process.cwd(), "public", "renderer", "template", "template.png");

    // Load all images in parallel for better performance
    const [frame, buffaloImage, signature1, signature2, signature3] = await Promise.all([
      loadImage(framePath),
      loadCertificatePhoto(buffaloData.imageUrl),
      loadImage(
        buffaloData?.certificate?.approvers.find(
          (approver) => approver.position == 0
        )?.signatureUrl || ""
      ).catch(() => null),
      loadImage(
        buffaloData?.certificate?.approvers.find(
          (approver) => approver.position == 1
        )?.signatureUrl || ""
      ).catch(() => null),
      loadImage(
        buffaloData?.certificate?.approvers.find(
          (approver) => approver.position == 2
        )?.signatureUrl || ""
      ).catch(() => null),
    ]);

    const canvas = createCanvas(frame.width, frame.height);
    const ctx = canvas.getContext("2d");

    ctx.drawImage(frame, 0, 0, frame.width, frame.height);
    ctx.drawImage(
      buffaloImage,
      imageInfo.x,
      imageInfo.y,
      imageInfo.width,
      imageInfo.height
    );

    //QR CODE
    const dataurl = qrGenerator(`https://jaothui.com/cert/${microchip}`);
    const qrimg = await loadImage(dataurl);
    ctx.drawImage(qrimg, qrPos.x, qrPos.y, qrPos.width, qrPos.height);

    //CERTIFICATION NO
    renderText(
      `${buffaloData?.certificate?.no}/${buffaloData?.certificate?.year}`,
      ctx,
      noPos.x,
      noPos.y
    );
    //BUFFALO NAME
    renderText(buffaloData?.name!, ctx, buffNamePos.x, buffNamePos.y);
    //BUFFALO MICROCHIP
    renderText(
      buffaloData?.certify.microchip!,
      ctx,
      microchipPos.x,
      microchipPos.y
    );
    //BUFFALO BIRTHDATE - birthdate is already in milliseconds from getMetadataForRendering
    const birthdate = parseThaiDate(buffaloData?.birthdate!);
    renderText(birthdate.date as string, ctx, bDayPos.x, bDayPos.y);
    renderText(birthdate.thaiMonth, ctx, bMonthPos.x, bMonthPos.y);
    renderText(birthdate.thaiYear as string, ctx, bYearPos.x, bYearPos.y);

    //BUFFALO COLOR
    renderText(
      buffaloData?.color! == "Albino" ? "เผือก" : "ดำ",
      ctx,
      colorPos.x,
      colorPos.y
    );

    //BUFFALO SEX
    renderText(
      buffaloData?.sex! == "Male" ? "ผู้" : "เมีย",
      ctx,
      sexPos.x,
      sexPos.y
    );

    //BUFFALO OWNER NAME
    const name = buffaloData?.certificate?.ownerName || "";
    const calcXPos = calculateXPositionOfName(name);
    const nameSize = name.length > 60 ? 12 : 14;

    renderText(
      buffaloData?.certificate?.ownerName || "",
      ctx,
      calcXPos,
      namePos.y,
      nameSize
    );

    //BUFFALO BORN AT
    renderText(buffaloData?.certificate?.bornAt || "", ctx, bornAtPos.x, bornAtPos.y);

    //BUFFALO's FATHER
    renderText(
      buffaloData?.certificate?.dadId == undefined
        ? ""
        : (JSON.parse(buffaloData?.certificate?.dadId!) as [string, string])[1],
      ctx,
      dadPos.x,
      dadPos.y
    );

    //BUFFALO's MOTHER
    renderText(
      buffaloData?.certificate?.momId == undefined
        ? ""
        : (JSON.parse(buffaloData?.certificate?.momId!) as [string, string])[1],
      ctx,
      momPos.x,
      momPos.y
    );

    //BUFFALO's fGRANDDAD
    renderText(
      buffaloData?.certificate?.fGranDadId == undefined
        ? ""
        : (
            JSON.parse(buffaloData?.certificate?.fGranDadId!) as [string, string]
          )[1],
      ctx,
      dGrandPaPos.x,
      dGrandPaPos.y
    );

    //BUFFALO's fGRANDMOM
    renderText(
      buffaloData?.certificate?.fGrandMomId == undefined
        ? ""
        : (
            JSON.parse(buffaloData?.certificate?.fGrandMomId!) as [
              string,
              string
            ]
          )[1],
      ctx,
      dGrandMaPos.x,
      dGrandMaPos.y
    );

    //BUFFALO's mGRANDDAD
    renderText(
      buffaloData?.certificate?.mGrandDadId == undefined
        ? ""
        : (
            JSON.parse(buffaloData?.certificate?.mGrandDadId!) as [
              string,
              string
            ]
          )[1],
      ctx,
      mGrandPaPos.x,
      mGrandPaPos.y
    );

    //BUFFALO's mGRANDMOM
    renderText(
      buffaloData?.certificate?.mGrandMomId == undefined
        ? ""
        : (
            JSON.parse(buffaloData?.certificate?.mGrandMomId!) as [
              string,
              string
            ]
          )[1],
      ctx,
      mGrandMaPos.x,
      mGrandMaPos.y
    );

    //Signature 1
    if (signature1) {
      ctx.drawImage(
        signature1,
        signatureImgPos.pos[0].x,
        signatureImgPos.pos[0].y,
        signatureImgPos.width,
        signatureImgPos.height
      );
    }

    //Signature 2
    if (signature2) {
      ctx.drawImage(
        signature2,
        signatureImgPos.pos[1].x,
        signatureImgPos.pos[1].y,
        signatureImgPos.width,
        signatureImgPos.height
      );
    }

    //Signature 3
    if (signature3) {
      ctx.drawImage(
        signature3,
        signatureImgPos.pos[2].x,
        signatureImgPos.pos[2].y,
        signatureImgPos.width,
        signatureImgPos.height
      );
    }
    renderText(
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 0
      )?.user.name || "",
      ctx,
      signatureNamePos.pos[0].x,
      signatureNamePos.pos[0].y,
      12
    );
    renderText(
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 1
      )?.user.name || "",
      ctx,
      signatureNamePos.pos[1].x,
      signatureNamePos.pos[1].y,
      12
    );
    renderText(
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 2
      )?.user.name || "",
      ctx,
      signatureNamePos.pos[2].x,
      signatureNamePos.pos[2].y,
      12
    );

    signatureJobRender(
      ctx,
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 0
      )?.job || "",
      10,
      "black",
      signatureJobPos.pos[0].x,
      signatureJobPos.pos[0].y
    );

    signatureJobRender(
      ctx,
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 1
      )?.job || "",
      10,
      "black",
      signatureJobPos.pos[1].x,
      signatureJobPos.pos[1].y
    );

    signatureJobRender(
      ctx,
      buffaloData?.certificate?.approvers.find(
        (approver) => approver.position == 2
      )?.job || "",
      10,
      "black",
      signatureJobPos.pos[2].x,
      signatureJobPos.pos[2].y
    );

    return canvas.toBuffer().toString("base64");
  } catch (error) {
    const reason = error instanceof Error && error.message.startsWith("CERTIFICATE_PHOTO_")
      ? error.message : "RENDER_FAILED";
    console.error("Certificate rendering failed", { tokenId: /^[0-9]{1,19}$/.test(tokenId) ? tokenId : undefined, reason });
    throw new Error("Certificate rendering failed");
  }
};

const qrGenerator = (url: string) => {
  let typeNumber: TypeNumber = 0;
  let errorCorrectionLevel: ErrorCorrectionLevel = "Q";
  let qr = qrcode(typeNumber, errorCorrectionLevel);
  qr.addData(url);
  qr.make();

  return qr.createDataURL();
};

const signatureJobRender = (
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
  fontColor: string,
  x: number,
  y: number
) => {
  let max_width = 127;
  let font = fontSize || 10;
  let lines = new Array();
  let width = 0,
    i,
    j;
  let result;
  let color = fontColor || "white";

  // Font and size is required for ctx.measureText()
  ctx.font = fontSize + "px Arial";

  // Start calculation
  while (text.length) {
    for (
      i = text.length;
      ctx.measureText(text.substr(0, i)).width > max_width;
      i--
    );

    result = text.substr(0, i);

    if (i !== text.length)
      for (
        j = 0;
        result.indexOf(" ", j) !== -1;
        j = result.indexOf(" ", j) + 1
      );

    lines.push(result.substr(0, j || result.length));
    width = Math.max(width, ctx.measureText(lines[lines.length - 1]).width);
    text = text.substring(lines[lines.length - 1].length, text.length);
  }

  // Calculate canvas size, add margin
  ctx.font = font + "px Kanit";

  // Render
  ctx.fillStyle = color;
  for (i = 0, j = lines.length; i < j; ++i) {
    ctx.fillText(lines[i], x, y + fontSize + (fontSize + 5) * i);
  }
};
