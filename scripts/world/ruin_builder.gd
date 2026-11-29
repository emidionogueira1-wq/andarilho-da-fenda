extends RefCounted

# Geometry is separate from collision. Repeated stonework uses MultiMesh batches.
var root: Node3D
var stone := Color("344957")
var accent := Color("5eead4")
var rng := RandomNumberGenerator.new()
var _materials: Dictionary = {}
var _grain: NoiseTexture2D
var _normal: NoiseTexture2D
var _kit_materials: Dictionary = {}

func _kit(asset_name: String, at: Vector3, dimensions: Vector3 = Vector3.ONE, rune_color: Color = Color.TRANSPARENT) -> Node3D:
    var path := "res://assets/models/environment/" + asset_name + ".glb"
    if not ResourceLoader.exists(path):
        return null
    var packed = load(path)
    if not packed is PackedScene:
        return null
    var instance := packed.instantiate() as Node3D
    instance.position = at
    instance.scale = dimensions
    root.add_child(instance)
    var luminous := accent if rune_color == Color.TRANSPARENT else rune_color
    for child in instance.find_children("*","MeshInstance3D",true,false):
        var item := child as MeshInstance3D
        for surface in range(item.mesh.get_surface_count()):
            var original := item.mesh.surface_get_material(surface) as StandardMaterial3D
            if not original:
                continue
            var material_name := original.resource_name
            var key := material_name + stone.to_html() + luminous.to_html()
            if not _kit_materials.has(key):
                var altered := original.duplicate() as StandardMaterial3D
                if "Stone" in material_name:
                    altered.albedo_color = original.albedo_color.lerp(stone,0.62)
                    altered.albedo_texture = _grain
                    altered.normal_enabled = true
                    altered.normal_texture = _normal
                    altered.normal_scale = 0.3
                    altered.roughness = 0.87
                elif "Rune" in material_name or "Crystal" in material_name or "Torch" in material_name:
                    altered.albedo_color = luminous
                    altered.emission_enabled = true
                    altered.emission = luminous
                    altered.emission_energy_multiplier = 1.5
                _kit_materials[key] = altered
            item.set_surface_override_material(surface,_kit_materials[key])
    return instance

func _init(parent: Node3D, stone_color: Color, rune_color: Color, seed_value: int = 1) -> void:
    root = parent
    stone = stone_color
    accent = rune_color
    rng.seed = seed_value
    var noise := FastNoiseLite.new()
    noise.seed = 381
    noise.frequency = 0.17
    noise.fractal_octaves = 3
    _grain = NoiseTexture2D.new()
    _grain.width = 128
    _grain.height = 128
    _grain.seamless = true
    _grain.noise = noise
    var grad := Gradient.new()
    grad.set_color(0, Color(0.6, 0.64, 0.68))
    grad.set_color(1, Color(1.0, 1.0, 1.0))
    _grain.color_ramp = grad
    _normal = NoiseTexture2D.new()
    _normal.width = 128
    _normal.height = 128
    _normal.seamless = true
    _normal.as_normal_map = true
    _normal.bump_strength = 2.0
    _normal.noise = noise

func material(color: Color, glow: float = 0.0) -> StandardMaterial3D:
    var key := color.to_html() + str(glow)
    if _materials.has(key):
        return _materials[key]
    var mat := StandardMaterial3D.new()
    mat.albedo_color = color
    mat.roughness = 0.87
    if glow > 0.0:
        mat.emission_enabled = true
        mat.emission = color
        mat.emission_energy_multiplier = glow
    else:
        mat.albedo_texture = _grain
        mat.normal_enabled = true
        mat.normal_texture = _normal
        mat.normal_scale = 0.25
    _materials[key] = mat
    return mat

func mesh(parent: Node3D, shape: Mesh, at: Vector3, mat: Material) -> MeshInstance3D:
    var result := MeshInstance3D.new()
    result.mesh = shape
    result.material_override = mat
    result.position = at
    parent.add_child(result)
    return result

func box(parent: Node3D, at: Vector3, size: Vector3, color: Color) -> MeshInstance3D:
    var shape := BoxMesh.new()
    shape.size = size
    return mesh(parent, shape, at, material(color))

func collision_box(parent: Node3D, at: Vector3, size: Vector3) -> StaticBody3D:
    var body := StaticBody3D.new()
    body.position = at
    body.collision_layer = 1
    body.collision_mask = 0
    var cs := CollisionShape3D.new()
    var shape := BoxShape3D.new()
    shape.size = size
    cs.shape = shape
    body.add_child(cs)
    parent.add_child(body)
    return body

func floor_rect(center: Vector3, size: Vector2, color: Color = Color.TRANSPARENT) -> void:
    var tint := stone if color == Color.TRANSPARENT else color
    collision_box(root, center - Vector3(0, 0.3, 0), Vector3(size.x, 0.6, size.y))
    var nx := maxi(1, int(ceil(size.x / 2.2)))
    var nz := maxi(1, int(ceil(size.y / 2.2)))
    var tile := BoxMesh.new()
    tile.size = Vector3(size.x / nx - 0.035, 0.18, size.y / nz - 0.035)
    var mm := MultiMesh.new()
    mm.transform_format = MultiMesh.TRANSFORM_3D
    mm.use_colors = true
    mm.mesh = tile
    mm.instance_count = nx * nz
    var mat := material(tint).duplicate() as StandardMaterial3D
    mat.vertex_color_use_as_albedo = true
    var batch := MultiMeshInstance3D.new()
    batch.multimesh = mm
    batch.material_override = mat
    root.add_child(batch)
    for x in range(nx):
        for z in range(nz):
            var pos := center + Vector3((x + 0.5) * size.x / nx - size.x / 2, -0.09, (z + 0.5) * size.y / nz - size.y / 2)
            var index := x * nz + z
            mm.set_instance_transform(index, Transform3D(Basis.IDENTITY, pos))
            var shade := rng.randf_range(0.82, 1.13)
            mm.set_instance_color(index, Color(shade, shade, shade))

func wall(center: Vector3, length: float, height: float, along_x: bool = true, thickness: float = 0.8) -> StaticBody3D:
    var dims := Vector3(length, height, thickness) if along_x else Vector3(thickness, height, length)
    var body := collision_box(root, center + Vector3(0, height / 2, 0), dims)
    var columns := maxi(1, int(ceil(length / 2.0)))
    var rows := maxi(1, int(ceil(height / 0.65)))
    var brick := BoxMesh.new()
    brick.size = Vector3(length / columns - 0.045, height / rows - 0.045, thickness + 0.05)
    var mm := MultiMesh.new()
    mm.transform_format = MultiMesh.TRANSFORM_3D
    mm.use_colors = true
    mm.mesh = brick
    mm.instance_count = columns * rows
    var mmi := MultiMeshInstance3D.new()
    mmi.multimesh = mm
    var mat := material(stone).duplicate() as StandardMaterial3D
    mat.vertex_color_use_as_albedo = true
    mmi.material_override = mat
    root.add_child(mmi)
    for row in range(rows):
        for col in range(columns):
            var distance := (col + 0.5) * length / columns - length / 2
            var pos := center + Vector3(distance if along_x else 0.0, (row + 0.5) * height / rows, 0.0 if along_x else distance)
            var basis := Basis.IDENTITY if along_x else Basis(Vector3.UP, PI / 2.0)
            mm.set_instance_transform(row * columns + col, Transform3D(basis, pos))
            var shade := rng.randf_range(0.83, 1.09)
            mm.set_instance_color(row * columns + col, Color(shade, shade, shade))
    box(root, center + Vector3(0, height + 0.08, 0), Vector3(length + 0.12, 0.18, thickness + 0.24) if along_x else Vector3(thickness + 0.24, 0.18, length + 0.12), stone.lightened(0.1))
    return body

func pillar(at: Vector3, height: float = 5.0, broken: bool = false) -> void:
    var ornament := _kit("runic_pillar",at,Vector3(1.0,height / 2.86,1.0)) if not broken else null
    if ornament:
        collision_box(root,at + Vector3(0,height / 2,0),Vector3(1.05,height,1.05))
        return
    var base := CylinderMesh.new()
    base.top_radius = 0.78
    base.bottom_radius = 0.94
    base.height = 0.35
    base.radial_segments = 8
    mesh(root, base, at + Vector3(0, 0.175, 0), material(stone.lightened(0.14)))
    var shaft := CylinderMesh.new()
    shaft.top_radius = 0.43 if broken else 0.58
    shaft.bottom_radius = 0.61
    shaft.height = height - 0.6
    shaft.radial_segments = 8
    mesh(root, shaft, at + Vector3(0, (height - 0.6) / 2 + 0.3, 0), material(stone))
    mesh(root, base, at + Vector3(0, height - 0.15, 0), material(stone.lightened(0.1)))
    collision_box(root, at + Vector3(0, height / 2, 0), Vector3(1.05, height, 1.05))
    for y in [1.0, 1.45, 1.9]:
        var rune := box(root, at + Vector3(0, y, 0.62), Vector3(0.28, 0.045, 0.025), accent)
        rune.material_override = material(accent, 1.4)
        rune.rotation.z = 0.35 if int(y * 10) % 2 == 0 else -0.35

func arch(at: Vector3, width: float = 7.0, height: float = 5.5) -> void:
    var radius := width / 2
    var leg := height - radius
    var ornament := _kit("portal_arch",at,Vector3(width / 3.05,height / 3.98,1.15))
    if ornament:
        for side in [-1.0,1.0]:
            collision_box(root,at + Vector3(side * radius,maxf(leg,1.0) / 2,0),Vector3(0.9,maxf(leg,1.0),1.25))
        return
    for side in [-1.0, 1.0]:
        var x: float = side * radius
        collision_box(root, at + Vector3(x, leg / 2, 0), Vector3(0.9, leg, 1.25))
        for y in range(maxi(1, int(ceil(leg / 0.6)))):
            box(root, at + Vector3(x, y * 0.6 + 0.3, 0), Vector3(0.92, 0.56, 1.28), stone.lightened(0.04))
    for i in range(13):
        var theta := PI * float(i) / 12.0
        var block := box(root, at + Vector3(cos(theta) * radius, leg + sin(theta) * radius, 0), Vector3(0.8, 0.65, 1.3), stone.lightened(0.08))
        block.rotation.z = theta - PI / 2

func stairs(start: Vector3, width: float, rise: float, length: float, direction: Vector3 = Vector3.FORWARD) -> Vector3:
    var node := Node3D.new()
    node.position = start
    node.rotation.y = atan2(-direction.x, -direction.z)
    root.add_child(node)
    var steps := maxi(4, int(ceil(rise / 0.22)))
    for i in range(steps):
        var h := rise * (i + 1) / steps
        var z := -length * (i + 0.5) / steps
        box(node, Vector3(0, h / 2, z), Vector3(width, h, length / steps + 0.01), stone.lightened(0.08 if i % 2 == 0 else 0.03))
    var body := StaticBody3D.new()
    var cs := CollisionShape3D.new()
    var shape := ConvexPolygonShape3D.new()
    var points := PackedVector3Array()
    for x in [-width / 2, width / 2]:
        points.append(Vector3(x, -0.2, 0))
        points.append(Vector3(x, -0.2, -length))
        points.append(Vector3(x, 0.0, 0))
        points.append(Vector3(x, rise, -length))
    shape.points = points
    cs.shape = shape
    body.add_child(cs)
    node.add_child(body)
    return start + direction.normalized() * length + Vector3.UP * rise

func ladder(bottom: Vector3, top: Vector3) -> void:
    var wood := Color("594130")
    var h := top.y - bottom.y + 0.6
    for side in [-0.56, 0.56]:
        box(root, bottom + Vector3(side, h / 2, 0), Vector3(0.11, h, 0.12), wood)
    for i in range(int(h / 0.35)):
        box(root, bottom + Vector3(0, 0.25 + i * 0.35, 0), Vector3(1.18, 0.09, 0.13), wood.lightened(0.18))

func torch(at: Vector3, color: Color = Color("ffb75b"), with_light: bool = true) -> void:
    var ornament := _kit("torch_sconce",at - Vector3(0,0.7,0),Vector3.ONE,color)
    if ornament:
        for child in ornament.find_children("*Torch*","MeshInstance3D",true,false):
            child.add_to_group("world_flames")
    else:
        box(root, at - Vector3(0, 0.32, 0), Vector3(0.16, 0.65, 0.16), Color("392b26"))
        var flame := PrismMesh.new()
        flame.size = Vector3(0.35, 0.76, 0.28)
        var f := mesh(root, flame, at + Vector3(0, 0.2, 0), material(color, 2.5))
        f.add_to_group("world_flames")
    if with_light:
        var light := OmniLight3D.new()
        light.position = at
        light.light_color = color
        light.light_energy = 1.25
        light.omni_range = 11.0
        light.shadow_enabled = false
        root.add_child(light)

func portal(at: Vector3, color: Color, radius: float = 2.0) -> Node3D:
    var node := Node3D.new()
    node.position = at
    root.add_child(node)
    var ring := TorusMesh.new()
    ring.inner_radius = radius - 0.1
    ring.outer_radius = radius + 0.15
    ring.rings = 32
    ring.ring_segments = 8
    var rim := mesh(node, ring, Vector3(0, radius + 0.25, 0), material(color, 2.3))
    rim.rotation.x = PI / 2.0
    var plane := QuadMesh.new()
    plane.size = Vector2(radius * 2, radius * 2)
    var shader := Shader.new()
    shader.code = "shader_type spatial; render_mode unshaded, cull_disabled, blend_add, depth_draw_never; uniform vec4 tint : source_color; void fragment(){ vec2 p=UV*2.0-1.0; float r=length(p); float a=atan(p.y,p.x); float bands=0.5+0.5*sin(17.0*r-3.0*a-TIME*2.7); float fade=smoothstep(1.0,0.78,r); float light=(0.24+0.7*bands+0.45*(1.0-r))*fade; ALBEDO=tint.rgb*light; ALPHA=fade*0.83; }"
    var sm := ShaderMaterial.new()
    sm.shader = shader
    sm.set_shader_parameter("tint", color)
    mesh(node, plane, Vector3(0, radius + 0.25, 0), sm)
    for i in range(8):
        var angle := TAU * i / 8.0
        var rune := box(node, Vector3(cos(angle) * (radius + 0.33), radius + 0.25 + sin(angle) * (radius + 0.33), 0), Vector3(0.24, 0.08, 0.12), color)
        rune.material_override = material(color, 1.6)
        rune.rotation.z = angle
    return node

func crystal(at: Vector3, color: Color, scale_value: float = 1.0) -> Node3D:
    var ornament := _kit("heal_crystal",at,Vector3.ONE * scale_value,color)
    if ornament:
        return ornament
    var group := Node3D.new()
    group.position = at
    root.add_child(group)
    var shape := CylinderMesh.new()
    shape.top_radius = 0.0
    shape.bottom_radius = 0.48 * scale_value
    shape.height = 1.2 * scale_value
    shape.radial_segments = 5
    mesh(group, shape, Vector3(0, 0.6 * scale_value, 0), material(color, 0.7))
    var bottom := CylinderMesh.new()
    bottom.top_radius = 0.48 * scale_value
    bottom.bottom_radius = 0.12 * scale_value
    bottom.height = 0.55 * scale_value
    bottom.radial_segments = 5
    mesh(group, bottom, Vector3(0, -0.275 * scale_value, 0), material(color.darkened(0.15), 0.5))
    return group

func pedestal(at: Vector3, color: Color = Color.TRANSPARENT) -> void:
    var ornament := _kit("key_pedestal",at)
    if ornament:
        var decorative_key := ornament.find_child("Golden_Key",true,false) as MeshInstance3D
        if decorative_key:
            decorative_key.hide()
        return
    var tint := stone.lightened(0.14) if color == Color.TRANSPARENT else color
    box(root, at + Vector3(0, 0.12, 0), Vector3(2.0, 0.24, 2.0), tint)
    box(root, at + Vector3(0, 0.55, 0), Vector3(1.25, 0.7, 1.25), tint.darkened(0.12))
    box(root, at + Vector3(0, 0.97, 0), Vector3(1.8, 0.16, 1.8), tint)

func key_model(at: Vector3) -> Node3D:
    var node := Node3D.new()
    node.position = at
    root.add_child(node)
    var ring := TorusMesh.new()
    ring.inner_radius = 0.18
    ring.outer_radius = 0.3
    ring.rings = 16
    ring.ring_segments = 6
    var m := mesh(node, ring, Vector3(0, 0.35, 0), material(Color("f5ce70"), 1.3))
    m.rotation.x = PI / 2
    for at_box in [Vector3(0, -0.1, 0), Vector3(0.13, -0.43, 0), Vector3(0.13, -0.25, 0)]:
        var p := box(node, at_box, Vector3(0.12, 0.65, 0.12) if at_box.x == 0.0 else Vector3(0.3, 0.1, 0.12), Color("f5ce70"))
        p.material_override = material(Color("f5ce70"), 1.3)
    return node

func sign_text(text_value: String, at: Vector3, color: Color = Color("d8e4ea")) -> void:
    var label := Label3D.new()
    label.text = text_value
    label.position = at
    label.font_size = 36
    label.pixel_size = 0.012
    label.modulate = color
    label.outline_size = 6
    label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
    label.no_depth_test = false
    root.add_child(label)
