<?php
// Super Admin: list every class with its school and current teacher, for the
// Edit Accounts class-assignment panel (superadmin only).
session_start();
header('Content-Type: application/json; charset=utf-8');
if (!in_array($_SESSION['role'] ?? null, ['superadmin', 'admin'], true)) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Not authorized.']);
    exit;
}
require_once __DIR__ . '/../users/db_config.php';
$conn = get_db_connection();
$res = $conn->query("
    SELECT c.id, c.name AS class_name, c.section, c.teacher_user_id, s.name AS school_name, u.name AS teacher_name
    FROM classes c
    JOIN schools s ON s.id = c.school_id
    LEFT JOIN users u ON u.id = c.teacher_user_id
    ORDER BY s.name, c.name, c.section
");
$rows = [];
while ($r = $res->fetch_assoc()) {
    $r['id'] = (int) $r['id'];
    $r['teacher_user_id'] = $r['teacher_user_id'] === null ? null : (int) $r['teacher_user_id'];
    $rows[] = $r;
}
$schools = [];
$sres = $conn->query("SELECT id, name, ward FROM schools ORDER BY name");
while ($sr = $sres->fetch_assoc()) {
    $sr['id'] = (int) $sr['id'];
    $schools[] = $sr;
}
$conn->close();
echo json_encode(['status' => 'success', 'classes' => $rows, 'schools' => $schools]);
