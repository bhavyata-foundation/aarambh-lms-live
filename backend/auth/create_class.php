<?php
// Super Admin: create a new class under an existing school, optionally giving
// it to a teacher straight away (superadmin/admin only). Used from Edit Accounts
// so new schools' classes can be set up without touching the database.
set_exception_handler(function($e){
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'error', 'message' => 'Server error: ' . $e->getMessage()]);
    exit;
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
ini_set('display_errors', '0');
session_start();
header('Content-Type: application/json; charset=utf-8');
if (!in_array($_SESSION['role'] ?? null, ['superadmin', 'admin'], true)) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Not authorized.']);
    exit;
}
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$schoolId = (int) ($in['school_id'] ?? 0);
$name     = trim((string) ($in['name'] ?? ''));
// Section (A, B, C...) for schools with more than one class of the same standard. Optional.
$section  = strtoupper(trim((string) ($in['section'] ?? '')));
if ($section !== '' && !preg_match('/^[A-Z0-9]{1,5}$/', $section)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Section must be a letter or short code, like A or B.']);
    exit;
}
$teacherId = isset($in['teacher_user_id']) && $in['teacher_user_id'] !== '' && $in['teacher_user_id'] !== null
    ? (int) $in['teacher_user_id'] : null;
if ($schoolId <= 0 || $name === '') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Choose a school and enter a class name.']);
    exit;
}
// The classes.name column is an ENUM('Junior KG','Senior KG'); anything else is rejected by MySQL.
if (!in_array($name, ['Junior KG', 'Senior KG'], true)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Class name must be Junior KG or Senior KG.']);
    exit;
}
require_once __DIR__ . '/../users/db_config.php';
$conn = get_db_connection();

$s = $conn->prepare('SELECT id FROM schools WHERE id = ?');
$s->bind_param('i', $schoolId); $s->execute();
$school = $s->get_result()->fetch_assoc(); $s->close();
if (!$school) { $conn->close(); http_response_code(404); echo json_encode(['status' => 'error', 'message' => 'School not found.']); exit; }

if ($teacherId !== null) {
    $u = $conn->prepare('SELECT id, role FROM users WHERE id = ?');
    $u->bind_param('i', $teacherId); $u->execute();
    $user = $u->get_result()->fetch_assoc(); $u->close();
    if (!$user || $user['role'] !== 'teacher') {
        $conn->close(); http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Only teacher accounts can be assigned to a class.']); exit;
    }
}

$dup = $conn->prepare('SELECT id FROM classes WHERE school_id = ? AND name = ? AND section = ?');
$dup->bind_param('iss', $schoolId, $name, $section); $dup->execute();
$exists = $dup->get_result()->fetch_assoc(); $dup->close();
if ($exists) { $conn->close(); http_response_code(409); echo json_encode(['status' => 'error', 'message' => 'That school already has this class and section.']); exit; }

$ins = $conn->prepare('INSERT INTO classes (school_id, name, section, teacher_user_id) VALUES (?, ?, ?, ?)');
$ins->bind_param('issi', $schoolId, $name, $section, $teacherId);
if (!$ins->execute()) {
    $err = $ins->error; $ins->close(); $conn->close();
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Could not create the class: ' . $err]); exit;
}
$newId = $conn->insert_id;
$ins->close();
$conn->close();
echo json_encode(['status' => 'success', 'class_id' => (int) $newId]);
