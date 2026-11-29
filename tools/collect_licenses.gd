extends SceneTree
## Preserve the runtime notices required when distributing the Web engine.
func _initialize() -> void:
 var file := FileAccess.open("res://third_party/GODOT_THIRD_PARTY_LICENSES.txt",FileAccess.WRITE)
 if not file:
  push_error("Cannot write runtime license notices")
  quit(1)
  return
 file.store_string("Godot Engine runtime notices\n\n"+Engine.get_license_text()+"\n\n")
 for item in Engine.get_copyright_info():
  file.store_string(str(item.get("name",""))+"\n")
  for part in item.get("parts",[]):
   for copyright in part.get("copyright",[]): file.store_string(str(copyright)+"\n")
   file.store_string("License: "+str(part.get("license",""))+"\n")
  file.store_string("\n")
 var licenses: Dictionary = Engine.get_license_info()
 for key in licenses:
  file.store_string("\n=== "+str(key)+" ===\n"+str(licenses[key])+"\n")
 file.close()
 quit(0)
