// frontend/components/PracticeTestRunner.tsx
"use client";
import React, {useState} from "react";

export default function PracticeTestRunner({json}:{json:string}){
  const data = JSON.parse(json);
  const qs = data.questions || [];
  const [i,setI]=useState(0); const [ans,setAns]=useState<any>({});
  const q = qs[i];

  const submit = ()=>{};
  const choose = (choice:any)=> setAns({...ans, [q.id]: choice});

  return (
    <div className="space-y-3">
      <h3 className="text-xl font-bold">{data.title}</h3>
      {q ? (
        <div className="border rounded p-4">
          <div className="mb-2 font-semibold">{i+1}. {q.question}</div>
          {q.type==="mcq" && q.choices?.map((c:string,idx:number)=>(
            <label key={idx} className="block">
              <input type="radio" name={q.id} onChange={()=>choose(idx)} checked={ans[q.id]===idx}/> {String.fromCharCode(65+idx)}. {c}
            </label>
          ))}
          {q.type==="short" && (
            <input className="border rounded p-2 w-full" value={ans[q.id]||""} onChange={e=>choose(e.target.value)} />
          )}
          {q.type==="essay" && (
            <textarea className="border rounded p-2 w-full h-32" value={ans[q.id]||""} onChange={e=>choose(e.target.value)} />
          )}
          <div className="flex justify-between mt-3">
            <button onClick={()=>setI(Math.max(0,i-1))} className="px-3 py-1 border rounded">Trước</button>
            <button onClick={()=>setI(Math.min(qs.length-1,i+1))} className="px-3 py-1 border rounded">Sau</button>
          </div>
          {"answer" in q && ans[q.id]!==undefined && (
            <div className="mt-3 bg-gray-50 border rounded p-3">
              <div className="font-semibold">Đáp án tham khảo:</div>
              <div className="whitespace-pre-wrap">{typeof q.answer==="number" ? q.choices[q.answer] : q.answer}</div>
              {q.explanation && <div className="text-sm opacity-80 mt-1">{q.explanation}</div>}
            </div>
          )}
        </div>
      ) : <div>Hết câu hỏi.</div>}
    </div>
  )
}
