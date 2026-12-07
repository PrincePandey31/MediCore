import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Portal } from "../src/components/portal";
const profile={id:"test",role:"NURSE",patientId:null,staffId:"test"};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("Portal",()=>{
  it("renders a sign-in screen without clinical records",()=>{render(<Portal/>);expect(screen.getByRole("heading",{name:"Welcome back"})).toBeTruthy();expect(screen.queryByRole("navigation")).toBeNull();});
  it("renders only nurse navigation after API login",async()=>{
    vi.stubGlobal("fetch",vi.fn(async(input:string)=>new Response(JSON.stringify(input.endsWith("/login")?{accessToken:"test"}:input.endsWith("/me")?profile:{items:[],limit:15}),{status:200,headers:{"Content-Type":"application/json"}})));
    render(<Portal/>);fireEvent.change(screen.getByLabelText("Email address"),{target:{value:"nurse@medicore.example"}});fireEvent.change(screen.getByLabelText("Password"),{target:{value:"test-password"}});fireEvent.click(screen.getByRole("button",{name:"Sign in"}));
    expect(await screen.findByRole("navigation")).toBeTruthy();expect(screen.getByRole("button",{name:"Departments"})).toBeTruthy();expect(screen.queryByRole("button",{name:"Encounters"})).toBeNull();
  });
  it("shows safe login failure",async()=>{vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({error:{message:"Invalid credentials"}}),{status:401})));render(<Portal/>);fireEvent.change(screen.getByLabelText("Email address"),{target:{value:"nurse@medicore.example"}});fireEvent.change(screen.getByLabelText("Password"),{target:{value:"incorrect"}});fireEvent.click(screen.getByRole("button",{name:"Sign in"}));expect((await screen.findByRole("alert")).textContent).toContain("Invalid credentials");});
});
