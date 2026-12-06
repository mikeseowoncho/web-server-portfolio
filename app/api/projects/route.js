import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import Project from "@/models/Project";

function isAuthorized(request) {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) return false;
  return request.headers.get("x-admin-key") === secret;
}

function isSafeHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// 1. 목록 조회 (GET)
export async function GET() {
  try {
    await dbConnect();
    const projects = await Project.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json(projects, { status: 200 });
  } catch (error) {
    console.error("=== MONGODB GET ERROR ===", error);
    return NextResponse.json(
      { error: "데이터를 불러오는 중 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}

// 2. 신규 카트리지 저장 (POST)
export async function POST(request) {
  try {
    if (!isAuthorized(request)) {
      return NextResponse.json(
        { error: "관리자 인증 키가 올바르지 않습니다." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const category = body.category === "legacy" ? "legacy" : "current";
    const week =
      typeof body.week === "string" ? body.week.trim().slice(0, 40) : "";
    const title =
      typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 300)
        : "";
    const repoUrl = typeof body.repoUrl === "string" ? body.repoUrl.trim() : "";
    const deployUrl =
      typeof body.deployUrl === "string" ? body.deployUrl.trim() : "";
    const tags = Array.isArray(body.tags)
      ? body.tags
          .filter((t) => typeof t === "string")
          .map((t) => t.trim().slice(0, 20))
          .filter(Boolean)
          .slice(0, 10)
      : [];

    if (!week || !title || !description) {
      return NextResponse.json(
        { error: "주차, 제목, 요약은 필수 입력 항목입니다." },
        { status: 400 },
      );
    }

    if (!isSafeHttpUrl(deployUrl) || (repoUrl && !isSafeHttpUrl(repoUrl))) {
      return NextResponse.json(
        { error: "유효한 http:// 또는 https:// URL만 등록할 수 있습니다." },
        { status: 400 },
      );
    }

    await dbConnect();
    const newProject = await Project.create({
      category,
      week,
      title,
      description,
      repoUrl,
      deployUrl,
      tags,
    });

    return NextResponse.json(newProject, { status: 201 });
  } catch (error) {
    console.error("=== MONGODB POST ERROR ===", error);
    return NextResponse.json(
      { error: "카트리지 저장 중 서버 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}

// 3. 카트리지 삭제 (DELETE)
export async function DELETE(request) {
  try {
    if (!isAuthorized(request)) {
      return NextResponse.json(
        { error: "관리자 인증 키가 올바르지 않습니다." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "유효하지 않은 카트리지 ID입니다." },
        { status: 400 },
      );
    }

    await dbConnect();
    const deleted = await Project.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "대상을 찾을 수 없습니다." },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { message: "Deleted successfully" },
      { status: 200 },
    );
  } catch (error) {
    console.error("=== MONGODB POST ERROR ===", error);
    return NextResponse.json(
      { error: `${error.name}: ${error.message}` },
      { status: 500 },
    );
  }
}
