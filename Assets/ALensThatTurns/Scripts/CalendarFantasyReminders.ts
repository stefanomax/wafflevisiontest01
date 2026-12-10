// Turns today's calendar items into floating fantasy 3D objects and speaks a briefing.
// NOTE: Lens Studio has no access to a phone calendar app, so items are authored in the
// `calendarItems` list below (edit it, or feed it from a web API later).

type CalendarItem = { title: string; time: string; kind: "meeting" | "task" | "event" | "deadline" };

@component
export class CalendarFantasyReminders extends BaseScriptComponent {
  @input crystalMesh: RenderMesh;
  @input ringMesh: RenderMesh;
  @input pyramidMesh: RenderMesh;
  @input orbMesh: RenderMesh;
  @input glowMaterial: Material;
  @input
  @allowUndefined
  @hint("Spoken briefing clip played at start")
  briefingVoice: AudioTrackAsset;

  @input
  @hint("Distance in front of the wearer (cm)")
  distance: number = 130;
  @input orbitRadius: number = 55;
  @input speakBriefing: boolean = true;

  private calendarItems: CalendarItem[] = [
    { title: "Team standup", time: "9:30 AM", kind: "meeting" },
    { title: "Finish the report", time: "1:00 PM", kind: "task" },
    { title: "Dentist appointment", time: "4:00 PM", kind: "event" },
    { title: "Submit invoice", time: "6:00 PM", kind: "deadline" },
  ];

  private pivot: SceneObject;
  private floaters: { obj: SceneObject; label: SceneObject; phase: number; baseY: number; spin: number }[] = [];
  private cam: SceneObject;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => this.start());
    this.createEvent("UpdateEvent").bind(() => this.tick());
  }

  private start() {
    this.cam = this.findCamera();
    this.pivot = global.scene.createSceneObject("CalendarOrbitPivot");
    this.placePivot();
    this.calendarItems.forEach((item, i) => this.spawn(item, i));
    if (this.speakBriefing) {
      const d = this.createEvent("DelayedCallbackEvent");
      d.bind(() => this.speak());
      d.reset(1.5);
    }
  }

  private findCamera(): SceneObject {
    const roots = global.scene.getRootObjectsCount();
    for (let i = 0; i < roots; i++) {
      const r = global.scene.getRootObject(i);
      if (r.getComponent("Component.Camera")) return r;
    }
    return null;
  }

  private placePivot() {
    if (!this.cam) return;
    const ct = this.cam.getTransform();
    const fwd = ct.back.uniformScale(-1); // camera looks down -Z
    const flat = new vec3(fwd.x, 0, fwd.z).normalize();
    this.pivot.getTransform().setWorldPosition(ct.getWorldPosition().add(flat.uniformScale(this.distance)));
  }

  private spawn(item: CalendarItem, index: number) {
    const palette: { [k: string]: vec4 } = {
      meeting: new vec4(0.35, 0.6, 1.0, 1),
      task: new vec4(0.4, 1.0, 0.6, 1),
      event: new vec4(1.0, 0.5, 0.9, 1),
      deadline: new vec4(1.0, 0.65, 0.2, 1),
    };
    const meshes: { [k: string]: RenderMesh } = {
      meeting: this.crystalMesh,
      task: this.pyramidMesh,
      event: this.orbMesh,
      deadline: this.ringMesh,
    };
    const obj = global.scene.createSceneObject("Fantasy_" + item.title);
    obj.setParent(this.pivot);
    const angle = (index / this.calendarItems.length) * Math.PI * 2;
    const baseY = (index % 2 === 0 ? 8 : -8);
    obj.getTransform().setLocalPosition(
      new vec3(Math.cos(angle) * this.orbitRadius, baseY, Math.sin(angle) * this.orbitRadius)
    );
    obj.getTransform().setLocalScale(vec3.one().uniformScale(10));

    const mv = obj.createComponent("Component.RenderMeshVisual");
    mv.mesh = meshes[item.kind];
    const mat = this.glowMaterial.clone();
    mat.mainPass.baseColor = palette[item.kind];
    mv.mainMaterial = mat;

    // floating label
    const label = global.scene.createSceneObject("Label_" + item.title);
    label.setParent(obj);
    label.getTransform().setLocalPosition(new vec3(0, 1.8, 0));
    label.getTransform().setLocalScale(vec3.one().uniformScale(0.18));
    const t = label.createComponent("Component.Text");
    t.text = item.title + "\n" + item.time;
    t.size = 60;
    t.horizontalAlignment = HorizontalAlignment.Center;
    t.textFill.color = new vec4(1, 1, 1, 1);

    this.floaters.push({ obj, label, phase: Math.random() * 6.28, baseY, spin: 40 + index * 15 });
  }

  private tick() {
    const t = getTime();
    if (this.pivot) {
      const pt = this.pivot.getTransform();
      pt.setLocalRotation(quat.angleAxis(t * 0.25, vec3.up()));
    }
    const camPos = this.cam ? this.cam.getTransform().getWorldPosition() : null;
    for (const f of this.floaters) {
      const tr = f.obj.getTransform();
      const p = tr.getLocalPosition();
      tr.setLocalPosition(new vec3(p.x, f.baseY + Math.sin(t * 1.4 + f.phase) * 4, p.z));
      tr.setLocalRotation(quat.angleAxis(t * (f.spin * 0.0175), new vec3(0.3, 1, 0.2).normalize()));
      if (camPos) {
        // keep label facing the wearer and upright (cancel parent's spin)
        const lt = f.label.getTransform();
        const dir = camPos.sub(lt.getWorldPosition());
        dir.y = 0;
        if (dir.length > 0.01) lt.setWorldRotation(quat.lookAt(dir.normalize(), vec3.up()));
      }
    }
  }

  private speak() {
    const items = this.calendarItems;
    const parts = items.map((it) => it.title + " at " + it.time);
    const list =
      parts.length > 1 ? parts.slice(0, -1).join(", ") + ", and " + parts[parts.length - 1] : parts[0];
    const text = "Today you need to do " + items.length + " things: " + list + ". Follow the glowing objects.";
    print("[CalendarFantasy] " + text);

    if (!this.briefingVoice) {
      print("[CalendarFantasy] No briefingVoice clip assigned; assign a voice audio asset to speak the briefing.");
      return;
    }
    const audio = this.getSceneObject().createComponent("Component.AudioComponent");
    audio.audioTrack = this.briefingVoice;
    audio.play(1);
  }
}
