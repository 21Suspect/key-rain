<?php
// Passes short notes between the phone and the computer (Key Rain): camera line-up (phone, mac) and remote control
// (remote: what the phone asks for, screen: what is playing, list: songs and looks). The room name is a long secret. A note counts for 40 seconds.
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');
header('Cache-Control: no-store');
header('Content-Type: application/json');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;
$room = $_GET['room'] ?? '';
$who = $_GET['who'] ?? '';
if (!is_string($room) || !preg_match('/^[0-9a-f]{32}$/D', $room) || !in_array($who, ['phone', 'mac', 'remote', 'screen', 'list', 'both'], true)) { http_response_code(400); exit('{"error":"room"}'); }
$dir = sys_get_temp_dir() . '/keyrain-link';
if (!is_dir($dir)) @mkdir($dir, 0700, true);
$file = "$dir/$room-$who.json";
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $body = file_get_contents('php://input', false, null, 0, 60001);
  if ($who === 'both' || strlen($body) > 60000 || !is_array(json_decode($body, true))) { http_response_code(400); exit('{"error":"content"}'); }
  $files = glob("$dir/*.json") ?: [];
  foreach ($files as $old) if (@filemtime($old) < time() - 3600) @unlink($old);
  if (count($files) > 2000) { http_response_code(503); exit('{"error":"busy"}'); }
  $new = "$file." . bin2hex(random_bytes(4));
  if (file_put_contents($new, $body) === false || !rename($new, $file)) { http_response_code(500); exit('{"error":"store"}'); }
  exit('{"ok":true}');
}
clearstatcache();
$read = function ($name) use ($dir, $room) {
  $file = "$dir/$room-$name.json";
  $note = @filemtime($file) > time() - 40 ? @file_get_contents($file) : false;
  return $note === false ? 'null' : $note;
};
echo $who === 'both' ? '{"remote":' . $read('remote') . ',"screen":' . $read('screen') . '}' : $read($who);
