import React, { useRef, useState } from "react";
import ReactDOM from "react-dom";
import grapesjs from "grapesjs";
import EmailDesigner from "../EmailDesigner";
import "primeicons/primeicons.css";
function Harness() {
 const ref = useRef(null), [snapshot,setSnapshot] = useState(null), [revision,setRevision] = useState(0), [saved,setSaved] = useState(null);
 window.emailDesignerTest = { editor: () => grapesjs.editors[grapesjs.editors.length-1], snapshot: () => ref.current.flush() };
 return <><EmailDesigner ref={ref} html={'<table role="presentation" width="100%"><tr><td><div data-gjs-type="text">Welcome to our store</div></td></tr></table>'} project={saved} revision={revision} onChange={setSnapshot} onBusy={()=>{}} canWrite={true} /><button id="reopen" onClick={()=>{setSaved(ref.current.flush().project);setRevision(value=>value+1);}}>Reopen design</button><pre id="exported">{snapshot?.html || ""}</pre></>;
}
ReactDOM.render(<Harness />,document.getElementById("root"));
