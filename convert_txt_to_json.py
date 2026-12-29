#!/usr/bin/env python3
"""Convert all UDTH .txt question bank files in doc/ into structured JSON and JS."""

import glob
import json
import os
import re
from typing import Any

MODULE_META = {
    "01": {
        "id": "module-01",
        "code": "Module 01",
        "title": "Hiểu biết về CNTT cơ bản",
        "shortTitle": "CNTT cơ bản",
        "icon": "cpu",
    },
    "02": {
        "id": "module-02",
        "code": "Module 02",
        "title": "Sử dụng máy tính cơ bản",
        "shortTitle": "Máy tính cơ bản",
        "icon": "monitor",
    },
    "03": {
        "id": "module-03",
        "code": "Module 03",
        "title": "Xử lý văn bản cơ bản (Word)",
        "shortTitle": "Word cơ bản",
        "icon": "file-text",
    },
    "04": {
        "id": "module-04",
        "code": "Module 04",
        "title": "Sử dụng bảng tính cơ bản (Excel)",
        "shortTitle": "Excel cơ bản",
        "icon": "table",
    },
    "05": {
        "id": "module-05",
        "code": "Module 05",
        "title": "Sử dụng trình chiếu cơ bản (PowerPoint)",
        "shortTitle": "PowerPoint cơ bản",
        "icon": "presentation",
    },
    "06": {
        "id": "module-06",
        "code": "Module 06",
        "title": "Sử dụng Internet cơ bản",
        "shortTitle": "Internet cơ bản",
        "icon": "globe",
    },
}

CAU_RE = re.compile(r"^\s*Câu\s+(\d+)\s*[\t:.]?\s*(.*)$", re.IGNORECASE)
OPT_RE = re.compile(r"^\s*([A-Da-d])\s*[\)\.]\s*(.*)$")
ANS_RE = re.compile(r"^\s*Đáp\s*án\s*[:\t ]*\s*([A-Za-z,\s]+)$", re.IGNORECASE)


def detect_module_num(filename: str) -> str:
    match = re.search(r"module\s*0?(\d+)", filename, re.IGNORECASE)
    if match:
        return match.group(1).zfill(2)
    return "00"


def parse_txt_file(filepath: str) -> tuple[list[dict[str, Any]], list[str]]:
    filename = os.path.basename(filepath)
    mod_num = detect_module_num(filename)
    meta = MODULE_META.get(
        mod_num,
        {
            "id": f"module-{mod_num}",
            "code": f"Module {mod_num}",
            "title": os.path.splitext(filename)[0],
            "shortTitle": os.path.splitext(filename)[0],
            "icon": "book",
        },
    )

    with open(filepath, "r", encoding="utf-8-sig") as f:
        lines = [line.rstrip("\r\n") for line in f]

    questions: list[dict[str, Any]] = []
    warnings: list[str] = []
    current: dict[str, Any] | None = None
    last_field: str | None = None  # "question" | "option"

    def finalize_question(q: dict[str, Any]) -> None:
        q["question"] = q["question"].strip()
        for opt in q["options"]:
            opt["text"] = opt["text"].strip()
        if len(q["options"]) != 4:
            warnings.append(f"{filename} Câu {q['number']}: có {len(q['options'])} đáp án")
        if not q["answers"]:
            warnings.append(f"{filename} Câu {q['number']}: thiếu đáp án đúng")
        if not q["question"]:
            warnings.append(f"{filename} Câu {q['number']}: nội dung câu hỏi trống")
        q["isMultipleChoice"] = len(q["answers"]) > 1
        questions.append(q)

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            continue

        cau_match = CAU_RE.match(raw_line)
        if cau_match:
            if current is not None:
                finalize_question(current)
            q_num = int(cau_match.group(1))
            q_text = cau_match.group(2).strip()
            current = {
                "id": f"{meta['id']}-q{q_num:03d}",
                "moduleId": meta["id"],
                "moduleCode": meta["code"],
                "number": q_num,
                "question": q_text,
                "options": [],
                "answers": [],
                "isMultipleChoice": False,
            }
            last_field = "question"
            continue

        if current is None:
            # Header lines before Câu 1
            continue

        ans_match = ANS_RE.match(raw_line)
        if ans_match:
            raw_ans = ans_match.group(1).upper()
            letters = [ch for ch in raw_ans if ch in "ABCD"]
            # Preserve order and deduplicate
            seen = set()
            current["answers"] = [x for x in letters if not (x in seen or seen.add(x))]
            last_field = None
            continue

        opt_match = OPT_RE.match(raw_line)
        if opt_match:
            label = opt_match.group(1).upper()
            text = opt_match.group(2).strip()
            current["options"].append({"label": label, "text": text})
            last_field = "option"
            continue

        # Continuation line for multi-line question or option
        if last_field == "question":
            current["question"] += "\n" + line
        elif last_field == "option" and current["options"]:
            current["options"][-1]["text"] += "\n" + line

    if current is not None:
        finalize_question(current)

    return questions, warnings


def main() -> None:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    doc_dir = os.path.join(base_dir, "doc")
    out_dir = os.path.join(base_dir, "data")
    os.makedirs(out_dir, exist_ok=True)

    txt_files = sorted(glob.glob(os.path.join(doc_dir, "*.txt")))
    if not txt_files:
        print(f"No .txt files found in {doc_dir}")
        return

    modules = []
    all_questions = []
    all_warnings = []

    for filepath in txt_files:
        mod_num = detect_module_num(os.path.basename(filepath))
        meta = MODULE_META.get(
            mod_num,
            {
                "id": f"module-{mod_num}",
                "code": f"Module {mod_num}",
                "title": os.path.splitext(os.path.basename(filepath))[0],
                "shortTitle": os.path.splitext(os.path.basename(filepath))[0],
                "icon": "book",
            },
        )
        questions, warnings = parse_txt_file(filepath)
        all_warnings.extend(warnings)
        all_questions.extend(questions)
        modules.append(
            {
                **meta,
                "sourceFile": os.path.basename(filepath),
                "questionCount": len(questions),
                "multipleChoiceCount": sum(1 for q in questions if q["isMultipleChoice"]),
            }
        )

    payload = {
        "title": "Ngân hàng câu hỏi Ứng dụng CNTT Cơ bản",
        "totalQuestions": len(all_questions),
        "modules": modules,
        "questions": all_questions,
    }

    json_path = os.path.join(out_dir, "questions.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    js_path = os.path.join(out_dir, "questions.js")
    with open(js_path, "w", encoding="utf-8") as f:
        f.write("// Auto-generated by convert_txt_to_json.py\n")
        f.write("window.QUIZ_DATA = ")
        json.dump(payload, f, ensure_ascii=False)
        f.write(";\n")

    print(f"Converted {len(txt_files)} files -> {len(all_questions)} questions")
    for m in modules:
        print(
            f"  - {m['code']}: {m['title']} ({m['questionCount']} câu, {m['multipleChoiceCount']} câu nhiều đáp án)"
        )
    if all_warnings:
        print(f"\nWarnings ({len(all_warnings)}):")
        for w in all_warnings[:20]:
            print(f"  ! {w}")
    else:
        print("\nNo warnings! All questions parsed cleanly.")

    print(f"\nOutput files:\n  - {json_path}\n  - {js_path}")


if __name__ == "__main__":
    main()

