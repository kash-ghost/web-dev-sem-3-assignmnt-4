import express from "express"
import dotenv from "dotenv"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { MongoClient, ObjectId } from "mongodb"
import { Server } from "socket.io"
import { createServer } from "http"
import { EventEmitter } from "events"
dotenv.config()
const app=express()
const server=createServer(app)
const io=new Server(server)
const events=new EventEmitter()
app.use(express.json())
const client=new MongoClient(process.env.MONGO_URI)
let users
let notes

events.on("user_registered",(username)=>{
  console.log(username+" registered successfully")
})

events.on("note_created",(title)=>{
  console.log("New note created: "+title)
})

events.on("chat_message",(message)=>{
  console.log("New chat message: "+message)
})

function authenticateToken(req,res,next){
  const header=req.headers.authorization
  if(!header||!header.startsWith("Bearer ")){
    return res.status(401).json({message:"No token provided"})
  }
  const token=header.split(" ")[1]
  jwt.verify(token,process.env.JWT_SECRET,(err,user)=>{
    if(err){
      return res.status(403).json({message:"Invalid token"})
    }
    req.user=user
    next()
  })
}

function adminOnly(req,res,next){
  if(req.user.role!=="admin"){
    return res.status(403).json({message:"Access denied"})
  }
  next()
}

app.post("/api/auth/signup",async(req,res)=>{
  try{
    const { username,email,password }=req.body
    if(!username||!email||!password){
      return res.status(400).json({message:"All fields are required"})
    }
    if(typeof email!=="string"||typeof password!=="string"||typeof username!=="string"){
      return res.status(400).json({message:"Invalid input"})
    }
    if(password.length<6){
      return res.status(400).json({message:"Password must be at least 6 characters"})
    }
    const userEmail=email.trim().toLowerCase()
    const existingUser=await users.findOne({email:userEmail})
    if(existingUser){
      return res.status(409).json({message:"Email already registered"})
    }
    const hashedPassword=await bcrypt.hash(password,10)
    const role=userEmail===process.env.ADMIN_EMAIL?.toLowerCase()?"admin":"user"
    const result=await users.insertOne({
      username:username.trim(),
      email:userEmail,
      password:hashedPassword,
      role
    })
    events.emit("user_registered",username.trim())
    res.status(201).json({
      message:"User registered",
      id:result.insertedId,
      username:username.trim(),
      email:userEmail,
      role
    })
  }catch(error){
    if(error.code===11000){
      return res.status(409).json({message:"Email already registered"})
    }
    res.status(500).json({message:"Signup failed"})
  }
})

app.post("/api/auth/login",async(req,res)=>{
  try{
    const { email,password }=req.body
    if(typeof email!=="string"||typeof password!=="string"){
      return res.status(400).json({message:"Email and password are required"})
    }
    const user=await users.findOne({email:email.trim().toLowerCase()})
    if(!user){
      return res.status(401).json({message:"Invalid email or password"})
    }
    const validPassword=await bcrypt.compare(password,user.password)
    if(!validPassword){
      return res.status(401).json({message:"Invalid email or password"})
    }
    const token=jwt.sign(
      {
        id:user._id.toString(),
        username:user.username,
        role:user.role
      },
      process.env.JWT_SECRET,
      {expiresIn:"1h"}
    )
    res.json({
      message:"Login successful",
      token,
      role:user.role
    })
  }catch(error){
    res.status(500).json({message:"Login failed"})
  }
})

app.get("/api/protected",authenticateToken,(req,res)=>{
  res.json({
    message:"You accessed a protected route",
    user:req.user
  })
})

app.get("/api/admin",authenticateToken,adminOnly,(req,res)=>{
  res.json({message:"Welcome Admin"})
})

app.post("/api/notes",authenticateToken,async(req,res)=>{
  try{
    const { title,content }=req.body
    if(!title||!content){
      return res.status(400).json({message:"Title and content required"})
    }
    const note={
      title,
      content,
      owner:req.user.id,
      createdAt:new Date(),
      updatedAt:new Date()
    }
    const result=await notes.insertOne(note)
    events.emit("note_created",title)

    res.status(201).json({
      message:"Note created",
      id:result.insertedId,
      ...note
    })
  }catch(error){
    res.status(500).json({message:"Could not create note"})
  }
})

app.get("/api/notes",authenticateToken,async(req,res)=>{
  try{
    const userNotes=await notes.find({owner:req.user.id}).toArray()
    res.json(userNotes)
  }catch(error){
    res.status(500).json({message:"Could not get notes"})
  }
})

app.put("/api/notes/:id",authenticateToken,async(req,res)=>{
  try{
    const { title,content }=req.body
    if(!ObjectId.isValid(req.params.id)){
      return res.status(400).json({message:"Invalid note ID"})
    }
    if(!title||!content){
      return res.status(400).json({message:"Title and content required"})
    }
    const result=await notes.updateOne(
      {
        _id:new ObjectId(req.params.id),
        owner:req.user.id
      },
      {
        $set:{
          title,
          content,
          updatedAt:new Date()
        }
      }
    )
    if(result.matchedCount===0){
      return res.status(404).json({message:"Note not found"})
    }
    res.json({message:"Note updated"})
  }catch(error){
    res.status(500).json({message:"Could not update note"})
  }
})

app.delete("/api/notes/:id",authenticateToken,async(req,res)=>{
  try{
    if(!ObjectId.isValid(req.params.id)){
      return res.status(400).json({message:"Invalid note ID"})
    }
    const result=await notes.deleteOne({
      _id:new ObjectId(req.params.id),
      owner:req.user.id
    })
    if(result.deletedCount===0){
      return res.status(404).json({message:"Note not found"})
    }
    res.json({message:"Note deleted"})
  }catch(error){
    res.status(500).json({message:"Could not delete note"})
  }
})

io.use((socket,next)=>{
  const token=socket.handshake.auth.token
  if(!token){
    return next(new Error("Authentication required"))
  }
  jwt.verify(token,process.env.JWT_SECRET,(err,user)=>{
    if(err){
      return next(new Error("Invalid token"))
    }
    socket.user=user
    next()
  })
})

io.on("connection",(socket)=>{
  console.log("User connected: "+socket.user.username)
  socket.on("join_room",(room)=>{
    if(typeof room!=="string"||room.trim()===""){
      return
    }
    socket.join(room)
    console.log(socket.user.username+" joined "+room)
  })
  socket.on("send_message",(data)=>{
    if(!data||typeof data.room!=="string"||typeof data.message!=="string"){
      return
    }
    const message={
      username:socket.user.username,
      message:data.message,
      room:data.room,
      time:new Date()
    }
    io.to(data.room).emit("receive_message",message)
    events.emit("chat_message",data.message)
  })
  socket.on("disconnect",()=>{
    console.log(socket.user.username+" disconnected")
  })
})

async function startServer(){
  try{
    if(!process.env.MONGO_URI||!process.env.JWT_SECRET){
      throw new Error("MONGO_URI and JWT_SECRET must be set in .env")
    }
    await client.connect()
    const db=client.db("secure_connect")
    users=db.collection("users")
    notes=db.collection("notes")
    await users.createIndex({email:1},{unique:true})
    server.listen(process.env.PORT||5000,()=>{
      console.log("Server running on port "+(process.env.PORT||5000))
    })
  }catch(error){
    console.log("Server could not start:",error.message)
    await client.close()
    process.exit(1)
  }
}
startServer()