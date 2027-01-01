import { postsIn } from "@/lib/domain/posts";
import { expect, test, vi } from "vitest";
import type { State, Workout } from "@/lib/domain/types";
import { editWorkout } from "@/lib/domain/workouts";
import { GET } from "./[photo]/route";
import { POST } from "./[photo]/open/route";

const workout: Workout = {
  id: "w", type: "gym", createdBy: "a", people: ["a","b"], date: "", createdAt: "",
  notes: [{ by: "a", text: "Once" }, { by: "b", text: "Public" }],
  shares: [{group:"g",by:"a"}], photos: [{id:"p",by:"a",once:true,seenBy:[]}],
};
const state: State = {
  people: ["a","b","c"].map(id => ({id,email:id,joined:true,language:null,theme:null,photo:null,messages:{}})),
  groups: [{id:"g",name:"",adminEmail:null,types:[],people:["a","b"].map(id=>({id,name:id}))}],
  workouts:[workout],
};
let email = "c";
const deleted = vi.fn(async (path:string) => path);
vi.mock("@/lib/session",()=>({getSession:async()=>({email})}));
vi.mock("@/lib/state",()=>({
  readState:async()=>state,
  updateState:async(change:(s:State)=>State)=>Object.assign(state,change(state)),
}));
vi.mock("@/lib/storage",()=>({
  readPhoto:async()=>new Response("image").body,
  deletePhoto:(path:string)=>deleted(path),
}));

test("only the author edits and opened privacy stays locked",()=>{
  for(const id of ["b","c"]) expect(()=>editWorkout([workout],"w",id,{type:"otro"})).toThrow();
  const edited = editWorkout([workout],"w","a",{type:"otro"});
  expect(edited).toEqual([{...workout,type:"otro"}]);
  const seen = {...workout,photos:[{...workout.photos[0],seenBy:["b"]}]};
  expect(()=>editWorkout([seen],"w","a",{once:false})).toThrow();
});

test("outsiders and direct requests fail and concurrent opens consume once",async()=>{
  const ctx = {params:Promise.resolve({photo:"p"})};
  const request = new Request("https://example.test/api/photos/p");
  const open = ()=>POST(request,ctx);
  expect((await open()).ok).toBe(false);
  email="a";
  expect((await open()).ok).toBe(true);
  expect(state.workouts[0].photos[0].seenBy).toEqual([]);
  email="b";
  expect((await GET(request,ctx)).ok).toBe(false);
  const notes = (viewer: string) => postsIn(state, "g", viewer)[0].notes;
  expect(notes("a")).toEqual(workout.notes);
  expect(notes("b")).toEqual([workout.notes[1]]);
  const results = await Promise.all([open(),open()]);
  expect(results.filter(r=>r.ok)).toHaveLength(1);
  expect(results.map(r => r.headers.get("X-Workout-Note")).filter(Boolean)).toEqual([Buffer.from("Once").toString("base64url")]);
  expect(notes("b")).toEqual([workout.notes[1]]);
  expect(notes("a")).toEqual(workout.notes);
  email="a";
  expect((await open()).ok).toBe(false);
  expect(deleted).toHaveBeenCalledWith("photos/p.jpg");
});
